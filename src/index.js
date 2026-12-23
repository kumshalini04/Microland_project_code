const express = require('express');
const path = require('path');
const { createSchema } = require('./db/schema');
const { seedIfNeeded } = require('./db/seed');
const eventsRouter = require('./routes/events.routes');
const usersRouter = require('./routes/users.routes');

createSchema();
const didSeed = seedIfNeeded();
const app = express();
const PORT = process.env.PORT || 3000;

app.use(express.json());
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
    console.error(error);
    res.status(500).json({ code: 'SERVER_ERROR', message: 'Something went wrong. Please try again.' });
});

if (require.main === module) {
    app.listen(PORT, () => {
        console.log(`FestFlow server is running on http://localhost:${PORT}`);
    });
}

module.exports = app;
