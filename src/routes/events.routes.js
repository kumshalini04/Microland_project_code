const express = require('express');
const db = require('../db/store');
const { requireUser } = require('../middleware/requireUser');
const {
  RegistrationError,
  createRegistration,
  getAvailability
} = require('../services/registration.service');

const router = express.Router();

const eventQuery = `
  SELECT e.*, COALESCE(r.taken, 0) AS seats_taken, e.capacity - COALESCE(r.taken, 0) AS seats_remaining
  FROM festflow.events e LEFT JOIN (
    SELECT event_id, CAST(count(*) AS INTEGER) AS taken FROM festflow.registrations
    WHERE status = 'Active' GROUP BY event_id
  ) r ON r.event_id = e.event_id`;

router.get('/', async (req, res, next) => {
  try {
    res.json({ events: await db.all(eventQuery + ' ORDER BY e.date, e.start_time') });
  } catch (error) { next(error); }
});

router.get('/:eventId', async (req, res, next) => {
  try {
    const event = await db.get(eventQuery + ' WHERE e.event_id = ?', req.params.eventId);
    if (!event) return res.status(404).json({ code: 'EVENT_NOT_FOUND', message: 'This event does not exist.' });
    const userId = req.get('x-user-id');
    if (!userId) return res.json({ event });
    const bookings = await db.all(`
      SELECT m.user_id, r.event_id, r.registration_id, r.team_name, e.event_name
      FROM festflow.registration_members m
      JOIN festflow.registrations r ON r.registration_id = m.registration_id
      JOIN festflow.events e ON e.event_id = r.event_id
      WHERE r.status = 'Active' AND (e.event_id = ? OR
        (e.date = ? AND e.start_time < ? AND e.end_time > ?))
      ORDER BY CASE WHEN e.event_id = ? THEN 1 ELSE 0 END
    `, event.event_id, event.date, event.end_time, event.start_time, event.event_id);
    const unavailable = {};
    let ticket = null;
    for (const row of bookings) {
      const registered = row.event_id === event.event_id;
      unavailable[row.user_id] = registered ? 'Already registered' : 'Time conflict with ' + row.event_name;
      if (registered && row.user_id === userId) {
        ticket = { ticketId: row.registration_id, teamName: row.team_name };
      }
    }
    res.set('Cache-Control', 'no-store').json({ event, unavailable, ticket });
  } catch (error) { next(error); }
});

router.get('/:eventId/availability', async (req, res, next) => {
  try {
    res.json(await getAvailability(req.params.eventId));
  } catch (error) {
    if (error instanceof RegistrationError) return res.status(error.status).json({code: error.code, message: error.message});
    next(error);
  }
});

router.post('/:eventId/registrations', requireUser('Participant'), async (req, res, next) => {
  try {
    const registration = await createRegistration(req.params.eventId, req.user, req.body || {});
    res.status(201).json(registration);
  } catch (error) {
    if (error instanceof RegistrationError) {
      return res.status(error.status).json({ code: error.code, message: error.message });
    }
    next(error);
  }
});

module.exports = router;
