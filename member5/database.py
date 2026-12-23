"""SQLite database layer for FestFlow Phase 1 (Check-in Desk).

Reads the real FestFlow dataset from the project-level data/ folder:
- events.csv        (event_id, event_name, category, date, start_time, end_time, venue, capacity, team_size_min, team_size_max, fee_inr)
- users.csv         (user_id, role, name, email)
- registrations.csv (registration_id, event_id, user_id, team_name, team_member_ids, registered_on)

Because the team's shared database is not finalized yet, this file stores
temporary local data in member5/festflow_checkin.db. When the shared DB is
ready, only this module needs to be adapted or replaced.
"""

from __future__ import annotations

import csv
import sqlite3
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

MEMBER5_DIR = Path(__file__).resolve().parent
PROJECT_ROOT = MEMBER5_DIR.parent
DATA_DIR = PROJECT_ROOT / "data"

DEFAULT_DB_PATH = MEMBER5_DIR / "festflow_checkin.db"
DEFAULT_EVENTS_CSV = DATA_DIR / "events.csv"
DEFAULT_USERS_CSV = DATA_DIR / "users.csv"
DEFAULT_REGISTRATIONS_CSV = DATA_DIR / "registrations.csv"


def count_seats_for_registration(team_member_ids: str) -> int:
    """Count unique participant seats consumed by a registration row.

    Individual registrations have empty team_member_ids and consume 1 seat.
    Team registrations store ';'-separated user IDs (e.g. 'U10;U11;U12').
    """
    raw = (team_member_ids or "").split(";")
    unique_members = list(dict.fromkeys(part.strip().upper() for part in raw if part.strip()))
    return len(unique_members) if unique_members else 1


class CheckInDatabase:
    """Encapsulates all SQLite queries for FestFlow Check-in Desk."""

    def __init__(self, db_path: str | Path = DEFAULT_DB_PATH) -> None:
        self.db_path = Path(db_path)

    def _connect(self) -> sqlite3.Connection:
        conn = sqlite3.connect(self.db_path)
        conn.row_factory = sqlite3.Row
        conn.execute("PRAGMA foreign_keys = ON;")
        return conn

    def setup(
        self,
        events_csv: str | Path = DEFAULT_EVENTS_CSV,
        users_csv: str | Path = DEFAULT_USERS_CSV,
        registrations_csv: str | Path = DEFAULT_REGISTRATIONS_CSV,
    ) -> None:
        """Create tables and load CSV data once (preserving attendance across restarts)."""
        self.db_path.parent.mkdir(parents=True, exist_ok=True)

        with self._connect() as conn:
            conn.executescript(
                """
                CREATE TABLE IF NOT EXISTS events (
                    event_id TEXT PRIMARY KEY,
                    event_name TEXT NOT NULL,
                    category TEXT NOT NULL,
                    date TEXT NOT NULL,
                    start_time TEXT NOT NULL,
                    end_time TEXT NOT NULL,
                    venue TEXT NOT NULL,
                    capacity INTEGER NOT NULL CHECK (capacity >= 0),
                    team_size_min INTEGER NOT NULL DEFAULT 1,
                    team_size_max INTEGER NOT NULL DEFAULT 1,
                    fee_inr INTEGER NOT NULL DEFAULT 0
                );

                CREATE TABLE IF NOT EXISTS users (
                    user_id TEXT PRIMARY KEY,
                    role TEXT NOT NULL,
                    name TEXT NOT NULL,
                    email TEXT NOT NULL
                );

                CREATE TABLE IF NOT EXISTS registrations (
                    registration_id TEXT PRIMARY KEY,
                    event_id TEXT NOT NULL,
                    user_id TEXT NOT NULL,
                    team_name TEXT NOT NULL DEFAULT '',
                    team_member_ids TEXT NOT NULL DEFAULT '',
                    registered_on TEXT NOT NULL,
                    -- Provisional column: defaults to 'active' because data/registrations.csv
                    -- does not yet include a cancellation status column.
                    status TEXT NOT NULL DEFAULT 'active',
                    FOREIGN KEY (event_id) REFERENCES events(event_id),
                    FOREIGN KEY (user_id) REFERENCES users(user_id)
                );

                CREATE TABLE IF NOT EXISTS attendance (
                    attendance_id INTEGER PRIMARY KEY AUTOINCREMENT,
                    registration_id TEXT UNIQUE NOT NULL,
                    event_id TEXT NOT NULL,
                    checked_in_at TEXT NOT NULL,
                    checked_in_by TEXT NOT NULL DEFAULT 'U02',
                    verification_method TEXT NOT NULL DEFAULT 'desk_manual',
                    masked_reference TEXT NOT NULL DEFAULT '',
                    FOREIGN KEY (registration_id) REFERENCES registrations(registration_id),
                    FOREIGN KEY (event_id) REFERENCES events(event_id)
                );
                """
            )

            # Non-destructive schema migration for Phase 1 databases
            existing_cols = {
                row[1] for row in conn.execute("PRAGMA table_info(attendance)").fetchall()
            }
            if "verification_method" not in existing_cols:
                conn.execute(
                    "ALTER TABLE attendance ADD COLUMN verification_method TEXT NOT NULL DEFAULT 'desk_manual'"
                )
            if "masked_reference" not in existing_cols:
                conn.execute(
                    "ALTER TABLE attendance ADD COLUMN masked_reference TEXT NOT NULL DEFAULT ''"
                )

            if conn.execute("SELECT COUNT(*) FROM events").fetchone()[0] == 0:
                self._load_events(conn, Path(events_csv))

            if conn.execute("SELECT COUNT(*) FROM users").fetchone()[0] == 0:
                self._load_users(conn, Path(users_csv))

            if conn.execute("SELECT COUNT(*) FROM registrations").fetchone()[0] == 0:
                self._load_registrations(conn, Path(registrations_csv))

            conn.commit()

    def _load_events(self, conn: sqlite3.Connection, csv_path: Path) -> None:
        if not csv_path.exists():
            raise FileNotFoundError(f"Missing events dataset: {csv_path}")

        with csv_path.open("r", encoding="utf-8-sig", newline="") as handle:
            rows = [
                (
                    row["event_id"].strip().upper(),
                    row["event_name"].strip(),
                    row["category"].strip(),
                    row["date"].strip(),
                    row["start_time"].strip(),
                    row["end_time"].strip(),
                    row["venue"].strip(),
                    int(row["capacity"].strip()),
                    int(row["team_size_min"].strip()),
                    int(row["team_size_max"].strip()),
                    int(row["fee_inr"].strip()),
                )
                for row in csv.DictReader(handle)
                if row.get("event_id", "").strip()
            ]

        conn.executemany(
            """
            INSERT OR IGNORE INTO events (
                event_id, event_name, category, date, start_time, end_time,
                venue, capacity, team_size_min, team_size_max, fee_inr
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            rows,
        )

    def _load_users(self, conn: sqlite3.Connection, csv_path: Path) -> None:
        if not csv_path.exists():
            raise FileNotFoundError(f"Missing users dataset: {csv_path}")

        with csv_path.open("r", encoding="utf-8-sig", newline="") as handle:
            rows = [
                (
                    row["user_id"].strip().upper(),
                    row["role"].strip(),
                    row["name"].strip(),
                    row["email"].strip(),
                )
                for row in csv.DictReader(handle)
                if row.get("user_id", "").strip()
            ]

        conn.executemany(
            """
            INSERT OR IGNORE INTO users (user_id, role, name, email)
            VALUES (?, ?, ?, ?)
            """,
            rows,
        )

    def _load_registrations(self, conn: sqlite3.Connection, csv_path: Path) -> None:
        if not csv_path.exists():
            raise FileNotFoundError(f"Missing registrations dataset: {csv_path}")

        with csv_path.open("r", encoding="utf-8-sig", newline="") as handle:
            rows = [
                (
                    row["registration_id"].strip().upper(),
                    row["event_id"].strip().upper(),
                    row["user_id"].strip().upper(),
                    row.get("team_name", "").strip(),
                    row.get("team_member_ids", "").strip(),
                    row.get("registered_on", "").strip(),
                    (row.get("status") or "active").strip().lower(),
                )
                for row in csv.DictReader(handle)
                if row.get("registration_id", "").strip()
            ]

        conn.executemany(
            """
            INSERT OR IGNORE INTO registrations (
                registration_id, event_id, user_id, team_name,
                team_member_ids, registered_on, status
            ) VALUES (?, ?, ?, ?, ?, ?, ?)
            """,
            rows,
        )

    def get_registration(self, registration_id: str) -> dict[str, Any] | None:
        """Fetch a registration joined with its primary participant and event details."""
        with self._connect() as conn:
            row = conn.execute(
                """
                SELECT
                    r.registration_id,
                    r.event_id,
                    r.user_id,
                    r.team_name,
                    r.team_member_ids,
                    r.registered_on,
                    r.status,
                    u.name AS participant_name,
                    u.email AS participant_email,
                    e.event_name,
                    e.category,
                    e.date,
                    e.start_time,
                    e.end_time,
                    e.venue,
                    e.capacity,
                    e.fee_inr
                FROM registrations r
                JOIN users u ON u.user_id = r.user_id
                JOIN events e ON e.event_id = r.event_id
                WHERE UPPER(r.registration_id) = UPPER(?)
                """,
                (registration_id,),
            ).fetchone()
        return dict(row) if row else None

    def get_users_by_ids(self, user_ids: list[str]) -> list[dict[str, Any]]:
        """Resolve semicolon-separated team member IDs into names and emails."""
        cleaned = [uid.strip().upper() for uid in user_ids if uid.strip()]
        if not cleaned:
            return []

        placeholders = ",".join("?" for _ in cleaned)
        with self._connect() as conn:
            rows = conn.execute(
                f"SELECT user_id, name, email, role FROM users WHERE user_id IN ({placeholders})",
                cleaned,
            ).fetchall()

        lookup = {row["user_id"]: dict(row) for row in rows}
        return [lookup[uid] for uid in cleaned if uid in lookup]

    def get_organisers(self) -> list[dict[str, Any]]:
        """List organiser accounts from users.csv for check-in attribution."""
        with self._connect() as conn:
            rows = conn.execute(
                "SELECT user_id, name, email FROM users WHERE LOWER(role) = 'organiser' ORDER BY user_id"
            ).fetchall()
        return [dict(row) for row in rows]

    def get_attendance_record(self, registration_id: str) -> dict[str, Any] | None:
        """Check whether a registration_id has already been checked in."""
        with self._connect() as conn:
            row = conn.execute(
                """
                SELECT attendance_id, registration_id, event_id, checked_in_at, checked_in_by,
                       verification_method, masked_reference
                FROM attendance
                WHERE UPPER(registration_id) = UPPER(?)
                """,
                (registration_id,),
            ).fetchone()
        return dict(row) if row else None

    def insert_attendance(
        self,
        registration_id: str,
        event_id: str,
        checked_in_by: str,
        verification_method: str = "desk_manual",
        masked_reference: str = "",
    ) -> dict[str, Any]:
        """Persist a new attendance entry (never stores full Aadhaar numbers)."""
        checked_in_at = datetime.now(timezone.utc).isoformat(timespec="seconds")
        with self._connect() as conn:
            cursor = conn.execute(
                """
                INSERT INTO attendance (
                    registration_id, event_id, checked_in_at, checked_in_by,
                    verification_method, masked_reference
                )
                VALUES (?, ?, ?, ?, ?, ?)
                """,
                (
                    registration_id.upper(),
                    event_id.upper(),
                    checked_in_at,
                    checked_in_by,
                    verification_method,
                    masked_reference,
                ),
            )
            conn.commit()
            return {
                "attendance_id": cursor.lastrowid,
                "registration_id": registration_id.upper(),
                "event_id": event_id.upper(),
                "checked_in_at": checked_in_at,
                "checked_in_by": checked_in_by,
                "verification_method": verification_method,
                "masked_reference": masked_reference,
            }

    def set_registration_status(self, registration_id: str, status: str) -> bool:
        """Update a registration's status (used by tests and future team integration)."""
        with self._connect() as conn:
            cursor = conn.execute(
                "UPDATE registrations SET status = ? WHERE UPPER(registration_id) = UPPER(?)",
                (status.strip().lower(), registration_id),
            )
            conn.commit()
            return cursor.rowcount > 0

    def list_registrations_with_status(self) -> list[dict[str, Any]]:
        """List all registrations with participant name, event name, and check-in state."""
        with self._connect() as conn:
            rows = conn.execute(
                """
                SELECT
                    r.registration_id,
                    r.event_id,
                    r.user_id,
                    r.team_name,
                    r.team_member_ids,
                    r.registered_on,
                    r.status,
                    u.name AS participant_name,
                    e.event_name,
                    e.venue,
                    e.date,
                    a.checked_in_at,
                    a.checked_in_by
                FROM registrations r
                JOIN users u ON u.user_id = r.user_id
                JOIN events e ON e.event_id = r.event_id
                LEFT JOIN attendance a ON a.registration_id = r.registration_id
                ORDER BY r.registration_id
                """
            ).fetchall()
        return [dict(row) for row in rows]

    def list_events_with_attendance(self) -> list[dict[str, Any]]:
        """Return all 15 events with accurate seat counts (team sizes + cancellations) and live check-ins."""
        with self._connect() as conn:
            event_rows = conn.execute(
                """
                SELECT
                    event_id, event_name, category, date, start_time, end_time,
                    venue, capacity, team_size_min, team_size_max, fee_inr
                FROM events
                ORDER BY date, start_time, event_id
                """
            ).fetchall()

            reg_rows = conn.execute(
                """
                SELECT event_id, team_member_ids, status
                FROM registrations
                """
            ).fetchall()

            att_rows = conn.execute(
                """
                SELECT event_id, COUNT(*) AS checked_in_count
                FROM attendance
                GROUP BY event_id
                """
            ).fetchall()

        active_regs: dict[str, int] = {}
        cancelled_regs: dict[str, int] = {}
        booked_participants: dict[str, int] = {}
        cancelled_participants: dict[str, int] = {}

        for row in reg_rows:
            ev_id = row["event_id"]
            seats = count_seats_for_registration(row["team_member_ids"])
            status = str(row["status"]).strip().lower()
            if status == "cancelled":
                cancelled_regs[ev_id] = cancelled_regs.get(ev_id, 0) + 1
                cancelled_participants[ev_id] = cancelled_participants.get(ev_id, 0) + seats
            elif status == "active":
                active_regs[ev_id] = active_regs.get(ev_id, 0) + 1
                booked_participants[ev_id] = booked_participants.get(ev_id, 0) + seats

        checked_in_map = {row["event_id"]: int(row["checked_in_count"]) for row in att_rows}

        results: list[dict[str, Any]] = []
        for row in event_rows:
            event = dict(row)
            ev_id = event["event_id"]
            capacity = int(event["capacity"])
            active = active_regs.get(ev_id, 0)
            cancelled = cancelled_regs.get(ev_id, 0)
            booked = booked_participants.get(ev_id, 0)
            released = cancelled_participants.get(ev_id, 0)
            checked_in = checked_in_map.get(ev_id, 0)

            event["active_registrations"] = active
            event["cancelled_registrations"] = cancelled
            event["booked_participants"] = booked
            event["cancelled_participants"] = released
            event["checked_in_count"] = checked_in
            event["available_seats"] = max(capacity - booked, 0)
            event["is_full"] = event["available_seats"] == 0
            event["attendance_rate"] = round((checked_in / active) * 100, 1) if active > 0 else 0.0
            results.append(event)
        return results

    def list_recent_check_ins(self, limit: int = 20) -> list[dict[str, Any]]:
        """Fetch most recent check-in logs joined with participant and event names."""
        with self._connect() as conn:
            rows = conn.execute(
                """
                SELECT
                    a.registration_id,
                    a.event_id,
                    a.checked_in_at,
                    a.checked_in_by,
                    a.verification_method,
                    a.masked_reference,
                    r.team_name,
                    u.name AS participant_name,
                    e.event_name,
                    e.venue
                FROM attendance a
                JOIN registrations r ON r.registration_id = a.registration_id
                JOIN users u ON u.user_id = r.user_id
                JOIN events e ON e.event_id = a.event_id
                ORDER BY a.attendance_id DESC
                LIMIT ?
                """,
                (limit,),
            ).fetchall()
        return [dict(row) for row in rows]
