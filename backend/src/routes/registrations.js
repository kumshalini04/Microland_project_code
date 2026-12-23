import { Router } from 'express'

const router = Router()

// Member 3 TODO: GET /events/:eventId, POST /registrations
// Use transaction() from db.js: lock the event (SELECT ... FOR UPDATE), then check
// capacity, time clash for every member, team size, valid participants.
export default router
