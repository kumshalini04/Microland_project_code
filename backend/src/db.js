import pg from 'pg'

pg.types.setTypeParser(1082, v => v) // keep DATE as 'YYYY-MM-DD', no timezone shift

export const pool = new pg.Pool({ connectionString: process.env.DATABASE_URL })

// Runs work(client) in one transaction: commit on success, rollback on error
export async function transaction(work) {
  const client = await pool.connect()
  try {
    await client.query('BEGIN')
    const result = await work(client)
    await client.query('COMMIT')
    return result
  } catch (error) {
    await client.query('ROLLBACK')
    throw error
  } finally {
    client.release()
  }
}
