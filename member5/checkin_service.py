"""Business logic for FestFlow Phase 1 Check-in Desk."""

from __future__ import annotations

import re
import sqlite3
from typing import Any

from database import CheckInDatabase

# Matches real FestFlow registration_id values like R001, R009, or future formats like REG-101.
TICKET_FORMAT = re.compile(r"^[A-Z0-9][A-Z0-9_-]{1,31}$")


class CheckInError(Exception):
    """Domain error with a machine-readable code and HTTP status code."""

    def __init__(
        self,
        message: str,
        code: str,
        status_code: int = 400,
        details: dict[str, Any] | None = None,
    ) -> None:
        super().__init__(message)
        self.message = message
        self.code = code
        self.status_code = status_code
        self.details = details or {}


class CheckInService:
    """Validates registration IDs, prevents bad check-ins, and computes live stats."""

    def __init__(self, db: CheckInDatabase) -> None:
        self.db = db

    def normalize_ticket_id(self, raw_ticket_id: Any) -> str:
        if not isinstance(raw_ticket_id, str):
            raise CheckInError(
                "Registration / Ticket ID must be a text value.",
                code="INVALID_FORMAT",
                status_code=400,
            )

        cleaned = raw_ticket_id.strip().upper()
        if not cleaned:
            raise CheckInError(
                "Please enter a Registration / Ticket ID (for example: R001).",
                code="EMPTY_TICKET_ID",
                status_code=400,
            )

        if not TICKET_FORMAT.match(cleaned):
            raise CheckInError(
                "Ticket ID format is invalid. Use letters, digits, '-' or '_' (example: R001).",
                code="INVALID_FORMAT",
                status_code=400,
            )

        return cleaned

    def _expand_team_members(self, team_member_ids: str) -> list[dict[str, Any]]:
        if not team_member_ids:
            return []
        ids = [part.strip() for part in team_member_ids.split(";") if part.strip()]
        return self.db.get_users_by_ids(ids)

    def ensure_eligible_for_check_in(self, raw_ticket_id: Any) -> dict[str, Any]:
        """Validate ticket ID exists, is active, and is not already checked in."""
        ticket_id = self.normalize_ticket_id(raw_ticket_id)

        registration = self.db.get_registration(ticket_id)
        if not registration:
            raise CheckInError(
                f"Ticket '{ticket_id}' does not exist in registrations.csv.",
                code="INVALID_TICKET",
                status_code=404,
            )

        status = str(registration["status"]).strip().lower()
        if status == "cancelled":
            raise CheckInError(
                f"Ticket '{ticket_id}' is cancelled and cannot be checked in.",
                code="CANCELLED_TICKET",
                status_code=409,
                details={
                    "registration_id": ticket_id,
                    "participant_name": registration["participant_name"],
                    "event_name": registration["event_name"],
                    "status": "cancelled",
                },
            )

        if status != "active":
            raise CheckInError(
                f"Ticket '{ticket_id}' has inactive status '{status}' and cannot be checked in.",
                code="INACTIVE_TICKET",
                status_code=409,
            )

        existing = self.db.get_attendance_record(ticket_id)
        if existing:
            raise CheckInError(
                f"Duplicate check-in blocked: '{ticket_id}' was already checked in at {existing['checked_in_at']}.",
                code="DUPLICATE_CHECK_IN",
                status_code=409,
                details={
                    "registration_id": ticket_id,
                    "participant_name": registration["participant_name"],
                    "event_name": registration["event_name"],
                    "checked_in_at": existing["checked_in_at"],
                    "checked_in_by": existing["checked_in_by"],
                },
            )

        return registration

    def check_in(
        self,
        raw_ticket_id: Any,
        checked_in_by: str = "U02",
        verification_method: str = "desk_manual",
        masked_reference: str = "",
    ) -> dict[str, Any]:
        """Validate a registration_id against FestFlow rules and record attendance."""
        registration = self.ensure_eligible_for_check_in(raw_ticket_id)
        ticket_id = registration["registration_id"]
        staff_id = (checked_in_by or "U02").strip()[:40] or "U02"

        try:
            attendance = self.db.insert_attendance(
                registration_id=ticket_id,
                event_id=registration["event_id"],
                checked_in_by=staff_id,
                verification_method=verification_method,
                masked_reference=masked_reference,
            )
        except sqlite3.IntegrityError as exc:
            raise CheckInError(
                f"Duplicate check-in blocked: '{ticket_id}' is already checked in.",
                code="DUPLICATE_CHECK_IN",
                status_code=409,
            ) from exc

        team_members = self._expand_team_members(registration.get("team_member_ids", ""))
        dashboard = self.get_dashboard()
        event_stats = next(
            (ev for ev in dashboard["events"] if ev["event_id"] == registration["event_id"]),
            None,
        )

        return {
            "status": "checked_in",
            "message": f"{registration['participant_name']} ({ticket_id}) checked in for {registration['event_name']}.",
            "ticket": {
                "registration_id": registration["registration_id"],
                "event_id": registration["event_id"],
                "event_name": registration["event_name"],
                "venue": registration["venue"],
                "date": registration["date"],
                "start_time": registration["start_time"],
                "end_time": registration["end_time"],
                "user_id": registration["user_id"],
                "participant_name": registration["participant_name"],
                "participant_email": registration["participant_email"],
                "team_name": registration["team_name"],
                "team_members": team_members,
                "checked_in_at": attendance["checked_in_at"],
                "checked_in_by": attendance["checked_in_by"],
                "verification_method": attendance["verification_method"],
                "masked_reference": attendance["masked_reference"],
            },
            "event_stats": event_stats,
            "summary": dashboard["summary"],
        }

    def get_dashboard(self) -> dict[str, Any]:
        """Aggregate total KPIs, event-wise attendance, registrations, and recent logs."""
        events = self.db.list_events_with_attendance()
        registrations = self.db.list_registrations_with_status()
        recent_check_ins = self.db.list_recent_check_ins(limit=20)
        organisers = self.db.get_organisers()

        total_capacity = sum(ev["capacity"] for ev in events)
        total_active = sum(ev["active_registrations"] for ev in events)
        total_booked_participants = sum(ev["booked_participants"] for ev in events)
        total_cancelled = sum(ev["cancelled_registrations"] for ev in events)
        total_checked_in = sum(ev["checked_in_count"] for ev in events)
        total_available = sum(ev["available_seats"] for ev in events)
        attendance_rate = round((total_checked_in / total_active) * 100, 1) if total_active > 0 else 0.0

        return {
            "summary": {
                "total_events": len(events),
                "total_capacity": total_capacity,
                "total_active_registrations": total_active,
                "total_booked_participants": total_booked_participants,
                "total_cancelled_registrations": total_cancelled,
                "total_available_seats": total_available,
                "total_checked_in": total_checked_in,
                "attendance_rate": attendance_rate,
            },
            "organisers": organisers,
            "events": events,
            "registrations": registrations,
            "recent_check_ins": recent_check_ins,
        }
