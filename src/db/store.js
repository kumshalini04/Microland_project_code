// Use the same parameterized queries for both databases.
const remote = process.env.FESTFLOW_STORAGE === 'supabase';
const sqlite = remote ? null : require('./connection');
const pool = remote ? new (require('pg').Pool)({
  host: process.env.FESTFLOW_PG_HOST,
  user: process.env.FESTFLOW_PG_USER,
  password: process.env.FESTFLOW_PG_PASSWORD,
  port: 6543,
  database: 'postgres',
  max: 4,
  connectionTimeoutMillis: 12000,
  idleTimeoutMillis: 30000,
  ssl: { ca: require('fs').readFileSync(require('path').join(__dirname, 'supabase-ca.crt'), 'utf8') }
}) : null;
pool?.on('error', error => console.error('Idle database connection closed', error.code));

function queries(client) {
  async function all(sql, ...values) {
    if (!remote) return sqlite.prepare(sql.replaceAll('festflow.', 'main.')).all(...values);
    let n = 0;
    const text = sql.replace(/\?/g, () => '$' + ++n);
    return (await client.query(text, values)).rows;
  }
  return {
    all,
    async get(...args) { return (await all(...args))[0]; },
    async run(sql, ...values) {
      if (remote) await all(sql, ...values);
      else sqlite.prepare(sql.replaceAll('festflow.', 'main.')).run(...values);
    }
  };
}

async function transaction(work) {
  const client = remote ? await pool.connect() : sqlite;
  const command = sql => remote ? client.query(sql) : sqlite.exec(sql);
  try {
    await command(remote ? 'BEGIN' : 'BEGIN IMMEDIATE');
    // Serialize capacity and schedule checks across all instances of this demo.
    if (remote) await command("SELECT pg_advisory_xact_lock(hashtext('festflow.registration'))");
    const result = await work(queries(client));
    await command('COMMIT');
    return result;
  } catch (error) {
    if (remote || sqlite.isTransaction) await command('ROLLBACK');
    throw error;
  } finally {
    if (remote) client.release();
  }
}

module.exports = { ...queries(pool), remote, transaction, pool };
