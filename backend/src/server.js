import express from 'express'
import cors from 'cors'
import { initDb } from './seed.js'
import auth from './routes/auth.js'
import events from './routes/events.js'
import registrations from './routes/registrations.js'
import organiser from './routes/organiser.js'
import checkin from './routes/checkin.js'

const app = express()
app.use(cors({ origin: process.env.FRONTEND_URL || 'http://localhost:5173' }))
app.use(express.json())
app.use('/api', auth, events, registrations, checkin)
app.use('/api/organiser', organiser)
app.use((error, req, res, next) => {
  console.error(error)
  res.status(500).json({ detail: 'Something went wrong on the server' })
})

await initDb()
app.listen(process.env.PORT || 8000, () => console.log('API running'))
