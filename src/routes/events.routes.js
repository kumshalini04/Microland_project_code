const express = require('express');
const db = require('../db/connection');
const { requireUser } = require('../middleware/requireUser');
const {
  RegistrationError,
  createRegistration,
  getAvailability,
  seatsTaken
} = require('../services/registration.service');

const router = express.Router();

function eventWithAvailability(eventId) {
  const event = db.prepare('SELECT * FROM events WHERE event_id = ?').get(eventId);
  if (!event) return null;
  const taken = seatsTaken(eventId);
  return { ...event, seats_taken: taken, seats_remaining: event.capacity - taken };
}

router.get('/', (req, res) => {
  const events = db.prepare('SELECT event_id FROM events ORDER BY date, start_time').all()
    .map(({ event_id }) => eventWithAvailability(event_id));
  res.json({ events });
});

router.get('/:eventId', (req, res) => {
  const event = eventWithAvailability(req.params.eventId);
  if (!event) return res.status(404).json({ code: 'EVENT_NOT_FOUND', message: 'This event does not exist.' });
  res.json({ event });
});

router.get('/:eventId/availability', (req, res) => {
  try {
    res.json(getAvailability(req.params.eventId));
  } catch (error) {
    res.status(error.status || 500).json({ code: error.code || 'SERVER_ERROR', message: error.message });
  }
});

router.post('/:eventId/registrations', requireUser('Participant'), (req, res) => {
  try {
    const registration = createRegistration(req.params.eventId, req.user, req.body || {});
    res.status(201).json(registration);
  } catch (error) {
    if (error instanceof RegistrationError) {
      return res.status(error.status).json({ code: error.code, message: error.message });
    }
    throw error;
  }
});

module.exports = router;
