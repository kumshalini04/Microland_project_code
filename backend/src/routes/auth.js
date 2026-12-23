import { Router } from 'express'
import { pool } from '../db.js'

const router = Router()

router.get('/users', async (req, res) => {
  const { rows } = await pool.query('SELECT * FROM users ORDER BY id')
  res.json(rows)
})

// Member 1 TODO: GET /me/registrations, DELETE /registrations/:ticketId
export default router
