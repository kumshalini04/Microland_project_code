import { Router } from 'express'
import { requireRole } from '../rules.js'

const router = Router()
router.use(requireRole('organiser'))

// Member 4 TODO:
// POST /events, PUT /events/:id
// GET /stats (registrations vs capacity), GET /export.csv
// POST /ai-writer (call the LLM here with process.env.LLM_API_KEY)
export default router
