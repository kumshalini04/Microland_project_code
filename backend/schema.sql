CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY, name TEXT NOT NULL, email TEXT,
  role TEXT NOT NULL CHECK (role IN ('organiser','participant')));
CREATE TABLE IF NOT EXISTS events (
  id TEXT PRIMARY KEY, name TEXT NOT NULL, category TEXT, date DATE NOT NULL,
  start_time TIME NOT NULL, end_time TIME NOT NULL, venue TEXT,
  capacity INT NOT NULL CHECK (capacity > 0),
  min_team INT NOT NULL DEFAULT 1, max_team INT NOT NULL DEFAULT 1,
  fee INT NOT NULL DEFAULT 0, description TEXT, social_post TEXT,
  CHECK (end_time > start_time), CHECK (min_team >= 1 AND max_team >= min_team));
CREATE TABLE IF NOT EXISTS registrations (
  ticket_id TEXT PRIMARY KEY, event_id TEXT NOT NULL REFERENCES events(id),
  registered_by TEXT NOT NULL REFERENCES users(id), team_name TEXT,
  registered_on DATE NOT NULL DEFAULT CURRENT_DATE, checked_in_at TIMESTAMPTZ);
CREATE TABLE IF NOT EXISTS registration_members (
  ticket_id TEXT NOT NULL REFERENCES registrations(ticket_id) ON DELETE CASCADE,
  user_id TEXT NOT NULL REFERENCES users(id),
  PRIMARY KEY (ticket_id, user_id));
