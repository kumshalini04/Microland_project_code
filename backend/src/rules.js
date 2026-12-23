// Shared rules. Everyone imports these; nobody rewrites them.
import { pool } from './db.js'

// Capacity counts registrations (a team takes 1 seat): Street Play allows 6-12 per team with capacity 10.
// Inside a transaction, pass the client as db.
export async function seatsLeft(eventId, db = pool) {
  const { rows } = await db.query(
    `SELECT e.capacity - COUNT(r.ticket_id)::int AS n FROM events e
     LEFT JOIN registrations r ON r.event_id = e.id
     WHERE e.id = $1 GROUP BY e.id`, [eventId])
  return rows[0]?.n ?? 0
}

// Demo-level role check: there are no passwords in this project
export const requireRole = role => async (req, res, next) => {
  const { rows } = await pool.query('SELECT * FROM users WHERE id = $1', [req.get('X-User-Id') ?? ''])
  if (rows[0]?.role !== role) return res.status(403).json({ detail: 'Not allowed for your role' })
  req.user = rows[0]
  next()
}
