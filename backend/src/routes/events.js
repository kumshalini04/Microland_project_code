import { Router } from 'express'
import { pool } from '../db.js'
import { seatsLeft } from '../rules.js'

const router = Router()

router.get('/events', async (req, res) => {
  const { rows } = await pool.query('SELECT * FROM events ORDER BY date, start_time')
  res.json(await Promise.all(rows.map(async e => ({ ...e, seats_left: await seatsLeft(e.id) }))))
})

// Member 2 TODO: filters (day, category, seats available)
export default router
