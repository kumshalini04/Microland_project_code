import { Router } from 'express'

const router = Router()

// Member 5 TODO: POST /checkin/:ticketId (requireRole('organiser'), block a second check-in),
// GET /attendance, POST /festbot (requireRole('participant'), uses live seat counts)
export default router
