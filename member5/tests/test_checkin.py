"""Automated pytest tests for FestFlow Phase 1 Check-in Desk."""

from __future__ import annotations

import sys
from pathlib import Path

import pytest

MEMBER5_DIR = Path(__file__).resolve().parent.parent
if str(MEMBER5_DIR) not in sys.path:
    sys.path.insert(0, str(MEMBER5_DIR))

from app import create_app
from database import CheckInDatabase


@pytest.fixture()
def desk_env(tmp_path: Path):
    db_path = tmp_path / "test_checkin.db"
    app = create_app(db_path=db_path)
    app.config["TESTING"] = True
    return {
        "db_path": db_path,
        "client": app.test_client(),
        "db": app.config["DB"],
    }


def test_real_dataset_loaded_accurately(desk_env):
    res = desk_env["client"].get("/api/dashboard")
    assert res.status_code == 200
    data = res.get_json()

    # Exact dataset counts from data/README.txt
    assert data["summary"]["total_events"] == 15
    assert data["summary"]["total_active_registrations"] == 9
    assert len(data["organisers"]) == 2

    # EV11 Cloud 101 Workshop has capacity 5 and 5 registrations -> FULL
    events = {ev["event_id"]: ev for ev in data["events"]}
    assert events["EV11"]["event_name"] == "Cloud 101 Workshop"
    assert events["EV11"]["capacity"] == 5
    assert events["EV11"]["active_registrations"] == 5
    assert events["EV11"]["available_seats"] == 0
    assert events["EV11"]["is_full"] is True


def test_home_and_health_endpoints(desk_env):
    client = desk_env["client"]
    assert client.get("/").status_code == 200
    health = client.get("/api/health").get_json()
    assert health["status"] == "ok"
    assert health["module"] == "member5-checkin-festbot-aadhaar"
    assert "festbot_configured" in health
    assert "ocr" in health


def test_valid_check_in_and_sqlite_persistence(desk_env):
    client = desk_env["client"]

    # Lowercase + extra spaces should still normalize cleanly to R001
    res = client.post("/api/check-in", json={"registration_id": " r001 ", "checked_in_by": "U02"})
    assert res.status_code == 200
    body = res.get_json()
    assert body["status"] == "checked_in"
    assert body["ticket"]["registration_id"] == "R001"
    assert body["ticket"]["participant_name"] == "Ananya Sharma"
    assert body["ticket"]["event_id"] == "EV11"
    assert body["event_stats"]["checked_in_count"] == 1
    assert body["summary"]["total_checked_in"] == 1

    # Reopen SQLite from scratch to verify persistence
    reopened = CheckInDatabase(desk_env["db_path"])
    record = reopened.get_attendance_record("R001")
    assert record is not None
    assert record["checked_in_by"] == "U02"


def test_team_registration_expands_team_members(desk_env):
    res = desk_env["client"].post("/api/check-in", json={"registration_id": "R008", "checked_in_by": "U02"})
    assert res.status_code == 200
    ticket = res.get_json()["ticket"]
    assert ticket["team_name"] == "Null Pointers"
    member_ids = [m["user_id"] for m in ticket["team_members"]]
    assert member_ids == ["U10", "U11", "U12"]


def test_duplicate_check_in_is_blocked(desk_env):
    client = desk_env["client"]
    assert client.post("/api/check-in", json={"registration_id": "R006"}).status_code == 200

    dup = client.post("/api/check-in", json={"registration_id": "R006"})
    assert dup.status_code == 409
    assert dup.get_json()["code"] == "DUPLICATE_CHECK_IN"


def test_cancelled_ticket_is_rejected(desk_env):
    # Mark R009 cancelled in the isolated temp DB to verify cancellation rule
    assert desk_env["db"].set_registration_status("R009", "cancelled") is True

    res = desk_env["client"].post("/api/check-in", json={"registration_id": "R009"})
    assert res.status_code == 409
    assert res.get_json()["code"] == "CANCELLED_TICKET"


def test_invalid_and_empty_tickets_rejected(desk_env):
    client = desk_env["client"]

    missing = client.post("/api/check-in", json={"registration_id": "R999"})
    assert missing.status_code == 404
    assert missing.get_json()["code"] == "INVALID_TICKET"

    empty = client.post("/api/check-in", json={"registration_id": "   "})
    assert empty.status_code == 400
    assert empty.get_json()["code"] == "EMPTY_TICKET_ID"

    bad = client.post("/api/check-in", json={"registration_id": "bad id!"})
    assert bad.status_code == 400
    assert bad.get_json()["code"] == "INVALID_FORMAT"
