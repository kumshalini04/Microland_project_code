const db = require('./connection');

function createSchema() {
  db.exec(`
    CREATE TABLE IF NOT EXISTS users (
      user_id TEXT PRIMARY KEY,
      role TEXT NOT NULL CHECK (role IN ('Organiser', 'Participant')),
      name TEXT NOT NULL,
      email TEXT NOT NULL UNIQUE
    );

    CREATE TABLE IF NOT EXISTS events (
      event_id TEXT PRIMARY KEY,
      event_name TEXT NOT NULL,
      category TEXT NOT NULL,
      date TEXT NOT NULL,
      start_time TEXT NOT NULL,
      end_time TEXT NOT NULL,
      venue TEXT NOT NULL,
      capacity INTEGER NOT NULL CHECK (capacity >= 0),
      team_size_min INTEGER NOT NULL CHECK (team_size_min >= 1),
      team_size_max INTEGER NOT NULL CHECK (team_size_max >= team_size_min),
      fee_inr INTEGER NOT NULL DEFAULT 0 CHECK (fee_inr >= 0),
      description TEXT
    );

    CREATE TABLE IF NOT EXISTS registrations (
      registration_id TEXT PRIMARY KEY,
      event_id TEXT NOT NULL REFERENCES events(event_id),
      registered_by_user_id TEXT NOT NULL REFERENCES users(user_id),
      team_name TEXT,
      registered_on TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'Active' CHECK (status IN ('Active', 'Cancelled')),
      checked_in_at TEXT
    );

    CREATE TABLE IF NOT EXISTS registration_members (
      registration_id TEXT NOT NULL REFERENCES registrations(registration_id) ON DELETE CASCADE,
      user_id TEXT NOT NULL REFERENCES users(user_id),
      PRIMARY KEY (registration_id, user_id)
    );

    CREATE INDEX IF NOT EXISTS idx_registrations_event_status
      ON registrations(event_id, status);
    CREATE INDEX IF NOT EXISTS idx_registration_members_user
      ON registration_members(user_id);
  `);
}

module.exports = { createSchema };
