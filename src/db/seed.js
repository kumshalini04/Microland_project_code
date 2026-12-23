const fs = require('fs');
const path = require('path');
const db = require('./connection');

const dataDirectory = path.resolve(__dirname, '../../P2_FestFlow_Data');

function readCsv(fileName) {
  const [headerLine, ...rows] = fs
    .readFileSync(path.join(dataDirectory, fileName), 'utf8')
    .trim()
    .split(/\r?\n/);
  const headers = headerLine.split(',');
  return rows.filter(Boolean).map((row) => {
    const values = row.split(',');
    return Object.fromEntries(headers.map((header, index) => [header, values[index] ?? '']));
  });
}

function seedIfNeeded() {
  const existing = db.prepare('SELECT COUNT(*) AS count FROM events').get();
  if (existing.count > 0) return false;

  const users = readCsv('users.csv');
  const events = readCsv('events.csv');
  const registrations = readCsv('registrations.csv');

  const insertUser = db.prepare(
    'INSERT INTO users (user_id, role, name, email) VALUES (?, ?, ?, ?)'
  );
  const insertEvent = db.prepare(`
    INSERT INTO events (
      event_id, event_name, category, date, start_time, end_time, venue,
      capacity, team_size_min, team_size_max, fee_inr
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);
  const insertRegistration = db.prepare(`
    INSERT INTO registrations (
      registration_id, event_id, registered_by_user_id, team_name, registered_on
    ) VALUES (?, ?, ?, ?, ?)
  `);
  const insertMember = db.prepare(
    'INSERT INTO registration_members (registration_id, user_id) VALUES (?, ?)'
  );

  db.transaction(() => {
    users.forEach((user) => insertUser.run(user.user_id, user.role, user.name, user.email));
    events.forEach((event) => insertEvent.run(
      event.event_id,
      event.event_name,
      event.category,
      event.date,
      event.start_time,
      event.end_time,
      event.venue,
      Number(event.capacity),
      Number(event.team_size_min),
      Number(event.team_size_max),
      Number(event.fee_inr)
    ));
    registrations.forEach((registration) => {
      const teamName = registration.team_name || null;
      insertRegistration.run(
        registration.registration_id,
        registration.event_id,
        registration.user_id,
        teamName,
        registration.registered_on
      );
      const members = registration.team_member_ids
        ? registration.team_member_ids.split(';')
        : [registration.user_id];
      [...new Set(members)].forEach((userId) => insertMember.run(registration.registration_id, userId));
    });
  })();

  return true;
}

module.exports = { seedIfNeeded };
