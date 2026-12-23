const express = require('express');
const path = require('path');
if (require.main === module && require('fs').existsSync(path.join(__dirname, '../.env'))) {
    process.loadEnvFile(path.join(__dirname, '../.env'));
}
const store = require('./db/store');
let didSeed = false;
if (!store.remote) {
    require('./db/schema').createSchema();
    didSeed = require('./db/seed').seedIfNeeded();
}
const eventsRouter = require('./routes/events.routes');
const usersRouter = require('./routes/users.routes');
const app = express();
const PORT = process.env.PORT || 3000;
const HOST = process.env.RENDER === 'true' ? '0.0.0.0' : '127.0.0.1';

app.disable('x-powered-by');
app.use(express.json({ limit: '16kb' }));
app.get('/healthz', (_req, res) => res.json({ status: 'ok' }));
app.use(express.static(path.resolve(__dirname, '../dist')));
app.use(express.static(path.resolve(__dirname, '../public')));
app.use('/api/events', eventsRouter);
app.use('/api/users', usersRouter);

app.get('/events/:eventId', (req, res) => {
    res.sendFile(path.resolve(__dirname, '../public/event-detail.html'));
});

app.get('/', (req, res) => {
    res.json({
        app: 'FestFlow API',
        seededOnStart: didSeed,
        registrationEndpoint: 'POST /api/events/:eventId/registrations'
    });
});

app.use((error, req, res, next) => {
    if (error.type === 'entity.parse.failed') {
        return res.status(400).json({ code: 'INVALID_JSON', message: 'Invalid JSON body.' });
    }
    console.error(error);
    res.status(500).json({ code: 'SERVER_ERROR', message: 'Something went wrong. Please try again.' });
});

if (require.main === module) {
    store.get('SELECT count(*) AS total FROM festflow.events').then(({total}) => {
        app.listen(PORT, HOST, () => {
            console.log(`FestFlow listening on ${HOST}:${PORT} (${store.remote ? 'Supabase' : 'SQLite'}, ${total} events)`);
        });
    }).catch(error => {
        console.error('Database connection failed', error.code, error.message);
        process.exitCode = 1;
        store.pool?.end();
    });
}

module.exports = app;
