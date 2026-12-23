const db = require('../db/connection');

class RegistrationError extends Error {
  constructor(code, message, status = 400) {
    super(message);
    this.code = code;
    this.status = status;
  }
}

function seatsTaken(eventId) {
  return db.prepare(`
    SELECT COUNT(*) AS count
    FROM registration_members members
    JOIN registrations registrations ON registrations.registration_id = members.registration_id
    WHERE registrations.event_id = ? AND registrations.status = 'Active'
  `).get(eventId).count;
}

function getAvailability(eventId) {
  const event = db.prepare('SELECT * FROM events WHERE event_id = ?').get(eventId);
  if (!event) throw new RegistrationError('EVENT_NOT_FOUND', 'This event does not exist.', 404);
  const taken = seatsTaken(eventId);
  return { eventId, capacity: event.capacity, seatsTaken: taken, seatsRemaining: event.capacity - taken };
}

function nextRegistrationId() {
  const last = db.prepare(`
    SELECT registration_id FROM registrations
    WHERE registration_id GLOB 'R[0-9]*'
    ORDER BY CAST(SUBSTR(registration_id, 2) AS INTEGER) DESC
    LIMIT 1
  `).get();
  const next = last ? Number(last.registration_id.slice(1)) + 1 : 1;
  return `R${String(next).padStart(3, '0')}`;
}

function validateMembers(event, actor, memberIds) {
  const uniqueMemberIds = [...new Set(memberIds)];
  if (uniqueMemberIds.length !== memberIds.length) {
    throw new RegistrationError('DUPLICATE_TEAM_MEMBER', 'Each team member can be selected only once.');
  }
  if (!uniqueMemberIds.includes(actor.user_id)) {
    throw new RegistrationError('REGISTRANT_MISSING', 'The registering participant must be included in the team.');
  }
  if (uniqueMemberIds.length < event.team_size_min || uniqueMemberIds.length > event.team_size_max) {
    throw new RegistrationError(
      'INVALID_TEAM_SIZE',
      `${event.event_name} requires ${event.team_size_min === event.team_size_max ? 'exactly' : 'a team of'} ${event.team_size_min}${event.team_size_min === event.team_size_max ? '' : `–${event.team_size_max}`} participant${event.team_size_max === 1 ? '' : 's'}.`
    );
  }

  const placeholders = uniqueMemberIds.map(() => '?').join(', ');
  const users = db.prepare(`SELECT user_id, role FROM users WHERE user_id IN (${placeholders})`).all(...uniqueMemberIds);
  if (users.length !== uniqueMemberIds.length || users.some((user) => user.role !== 'Participant')) {
    throw new RegistrationError('INVALID_TEAM_MEMBER', 'Every team member must be a valid participant.');
  }
  return uniqueMemberIds;
}

function assertNoDuplicateOrClash(event, memberIds) {
  const duplicate = db.prepare(`
    SELECT members.user_id
    FROM registration_members members
    JOIN registrations registrations ON registrations.registration_id = members.registration_id
    WHERE registrations.event_id = ? AND registrations.status = 'Active'
      AND members.user_id IN (${memberIds.map(() => '?').join(', ')})
    LIMIT 1
  `).get(event.event_id, ...memberIds);
  if (duplicate) {
    throw new RegistrationError('ALREADY_REGISTERED', `${duplicate.user_id} is already registered for this event.`);
  }

  const clash = db.prepare(`
    SELECT members.user_id, events.event_name, events.start_time, events.end_time
    FROM registration_members members
    JOIN registrations registrations ON registrations.registration_id = members.registration_id
    JOIN events ON events.event_id = registrations.event_id
    WHERE registrations.status = 'Active'
      AND events.date = ?
      AND events.start_time < ?
      AND ? < events.end_time
      AND members.user_id IN (${memberIds.map(() => '?').join(', ')})
    LIMIT 1
  `).get(event.date, event.end_time, event.start_time, ...memberIds);
  if (clash) {
    throw new RegistrationError(
      'TIME_CLASH',
      `${clash.user_id} is already registered for ${clash.event_name} (${clash.start_time}–${clash.end_time}).`
    );
  }
}

const createRegistration = db.transaction((eventId, actor, payload) => {
  const event = db.prepare('SELECT * FROM events WHERE event_id = ?').get(eventId);
  if (!event) throw new RegistrationError('EVENT_NOT_FOUND', 'This event does not exist.', 404);

  const memberIds = Array.isArray(payload.memberIds) && payload.memberIds.length
    ? payload.memberIds.map(String)
    : [actor.user_id];
  const members = validateMembers(event, actor, memberIds);
  assertNoDuplicateOrClash(event, members);

  const availability = getAvailability(eventId);
  if (availability.seatsRemaining < members.length) {
    throw new RegistrationError(
      'EVENT_FULL',
      `${event.event_name} has only ${availability.seatsRemaining} seat${availability.seatsRemaining === 1 ? '' : 's'} left.`
    );
  }

  const registrationId = nextRegistrationId();
  db.prepare(`
    INSERT INTO registrations (registration_id, event_id, registered_by_user_id, team_name, registered_on)
    VALUES (?, ?, ?, ?, ?)
  `).run(registrationId, eventId, actor.user_id, payload.teamName?.trim() || null, new Date().toISOString());
  const addMember = db.prepare('INSERT INTO registration_members (registration_id, user_id) VALUES (?, ?)');
  members.forEach((memberId) => addMember.run(registrationId, memberId));

  const updatedAvailability = getAvailability(eventId);
  return {
    registrationId,
    ticketId: registrationId,
    eventId,
    teamMemberIds: members,
    seatsRemaining: updatedAvailability.seatsRemaining,
    message: 'Registration confirmed.'
  };
});

module.exports = { RegistrationError, createRegistration, getAvailability, seatsTaken };
