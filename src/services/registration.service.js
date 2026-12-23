const store = require('../db/store');

class RegistrationError extends Error {
  constructor(code, message, status = 400) {
    super(message);
    this.code = code;
    this.status = status;
  }
}

async function seatsTaken(eventId, db = store) {
  return Number((await db.get(`
    SELECT COUNT(*) AS count
    FROM festflow.registrations
    WHERE registrations.event_id = ? AND registrations.status = 'Active'
  `, eventId)).count);
}

async function getAvailability(eventId, db = store) {
  const event = await db.get('SELECT * FROM festflow.events WHERE event_id = ?', eventId);
  if (!event) throw new RegistrationError('EVENT_NOT_FOUND', 'This event does not exist.', 404);
  const taken = await seatsTaken(eventId, db);
  return { eventId, capacity: event.capacity, seatsTaken: taken, seatsRemaining: event.capacity - taken };
}

async function nextRegistrationId(db) {
  if (store.remote) {
    const { id } = await db.get("SELECT nextval('festflow.ticket_number') AS id");
    return 'R' + String(id).padStart(3, '0');
  }
  const last = await db.get(`
    SELECT registration_id FROM festflow.registrations
    WHERE registration_id GLOB 'R[0-9]*'
    ORDER BY CAST(SUBSTR(registration_id, 2) AS INTEGER) DESC
    LIMIT 1
  `);
  const next = last ? Number(last.registration_id.slice(1)) + 1 : 1;
  return `R${String(next).padStart(3, '0')}`;
}

async function validateMembers(db, event, actor, memberIds) {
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
  const users = await db.all(`SELECT user_id, role FROM festflow.users WHERE user_id IN (${placeholders})`, ...uniqueMemberIds);
  if (users.length !== uniqueMemberIds.length || users.some((user) => user.role !== 'Participant')) {
    throw new RegistrationError('INVALID_TEAM_MEMBER', 'Every team member must be a valid participant.');
  }
  return uniqueMemberIds;
}

async function assertNoDuplicateOrClash(db, event, memberIds) {
  const duplicate = await db.get(`
    SELECT members.user_id, u.name
    FROM festflow.registration_members members
    JOIN festflow.users u ON u.user_id = members.user_id
    JOIN festflow.registrations registrations ON registrations.registration_id = members.registration_id
    WHERE registrations.event_id = ? AND registrations.status = 'Active'
      AND members.user_id IN (${memberIds.map(() => '?').join(', ')})
    LIMIT 1
  `, event.event_id, ...memberIds);
  if (duplicate) {
    throw new RegistrationError('ALREADY_REGISTERED',
      `${duplicate.name} (${duplicate.user_id}) is already registered for ${event.event_name}. Refresh to see current availability.`);
  }

  const clash = await db.get(`
    SELECT members.user_id, events.event_name, events.start_time, events.end_time
    FROM festflow.registration_members members
    JOIN festflow.registrations registrations ON registrations.registration_id = members.registration_id
    JOIN festflow.events ON events.event_id = registrations.event_id
    WHERE registrations.status = 'Active'
      AND events.date = ?
      AND events.start_time < ?
      AND ? < events.end_time
      AND members.user_id IN (${memberIds.map(() => '?').join(', ')})
    LIMIT 1
  `, event.date, event.end_time, event.start_time, ...memberIds);
  if (clash) {
    throw new RegistrationError(
      'TIME_CLASH',
      `${clash.user_id} is already registered for ${clash.event_name} (${clash.start_time}–${clash.end_time}).`
    );
  }
}

const createRegistration = (eventId, actor, payload) => store.transaction(async db => {
  const event = await db.get('SELECT * FROM festflow.events WHERE event_id = ?', eventId);
  if (!event) throw new RegistrationError('EVENT_NOT_FOUND', 'This event does not exist.', 404);

  if ((payload.teamName != null && typeof payload.teamName !== 'string') ||
      (payload.memberIds !== undefined && (!Array.isArray(payload.memberIds) ||
       !payload.memberIds.length || payload.memberIds.some(id => typeof id !== 'string')))) {
    throw new RegistrationError('INVALID_PAYLOAD', 'Provide a team name as text and a non-empty list of participant IDs.');
  }
  const memberIds = Array.isArray(payload.memberIds) && payload.memberIds.length
    ? payload.memberIds.map(String)
    : [actor.user_id];
  const members = await validateMembers(db, event, actor, memberIds);
  await assertNoDuplicateOrClash(db, event, members);

  const availability = await getAvailability(eventId, db);
  if (availability.seatsRemaining < 1) {
    throw new RegistrationError(
      'EVENT_FULL',
      `${event.event_name} has only ${availability.seatsRemaining} seat${availability.seatsRemaining === 1 ? '' : 's'} left.`
    );
  }

  const registrationId = await nextRegistrationId(db);
  await db.run(`
    INSERT INTO festflow.registrations (registration_id, event_id, registered_by_user_id, team_name, registered_on)
    VALUES (?, ?, ?, ?, ?)
  `, registrationId, eventId, actor.user_id, payload.teamName?.trim() || null, new Date().toISOString());
  for (const memberId of members) {
    await db.run('INSERT INTO festflow.registration_members (registration_id, user_id) VALUES (?, ?)', registrationId, memberId);
  }

  const updatedAvailability = await getAvailability(eventId, db);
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
