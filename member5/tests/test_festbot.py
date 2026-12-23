"""Automated tests for FestFlow Phase 2 — FestBot AI Assistant."""

from __future__ import annotations

import sys
from pathlib import Path
from types import SimpleNamespace

import pytest

MEMBER5_DIR = Path(__file__).resolve().parent.parent
if str(MEMBER5_DIR) not in sys.path:
    sys.path.insert(0, str(MEMBER5_DIR))

from app import create_app
from festbot_service import FestBotService


class StubModels:
    def __init__(self, reply_text: str | None = None, error: Exception | None = None) -> None:
        self.reply_text = reply_text
        self.error = error
        self.last_kwargs: dict = {}

    def generate_content(self, **kwargs):
        self.last_kwargs = kwargs
        if self.error is not None:
            raise self.error
        return SimpleNamespace(text=self.reply_text)


class StubClient:
    def __init__(self, reply_text: str | None = None, error: Exception | None = None) -> None:
        self.models = StubModels(reply_text=reply_text, error=error)


@pytest.fixture()
def bot_env(tmp_path: Path):
    db_path = tmp_path / "test_festbot.db"
    base_app = create_app(db_path=db_path)
    db = base_app.config["DB"]
    stub_client = StubClient(reply_text="EV11 Cloud 101 Workshop is FULL (0 seats left out of 5).")
    service = FestBotService(db=db, client=stub_client)
    app = create_app(db_path=db_path, festbot=service)
    app.config["TESTING"] = True
    return {"db": db, "db_path": db_path, "client": app.test_client(), "stub": stub_client, "service": service}


def test_navigation_and_festbot_page_render(bot_env):
    client = bot_env["client"]
    desk_html = client.get("/").data.decode("utf-8")
    bot_html = client.get("/festbot").data.decode("utf-8")

    assert "/festbot" in desk_html
    assert "FestBot" in bot_html
    assert "Check-in Desk" in bot_html


def test_team_size_and_cancellation_seat_math(bot_env):
    client = bot_env["client"]
    events = {ev["event_id"]: ev for ev in client.get("/api/festbot/events").get_json()["events"]}

    # EV01 has R008 with 3 team members (U10;U11;U12) -> 3 seats booked, 57 available
    assert events["EV01"]["active_registrations"] == 1
    assert events["EV01"]["booked_participants"] == 3
    assert events["EV01"]["available_seats"] == 57
    assert events["EV01"]["is_full"] is False

    # EV11 has 5 solo registrations with capacity 5 -> FULL
    assert events["EV11"]["booked_participants"] == 5
    assert events["EV11"]["available_seats"] == 0
    assert events["EV11"]["is_full"] is True

    # Cancelling R008 releases all 3 team seats back to EV01
    assert bot_env["db"].set_registration_status("R008", "cancelled") is True
    updated = {ev["event_id"]: ev for ev in client.get("/api/festbot/events").get_json()["events"]}
    assert updated["EV01"]["booked_participants"] == 0
    assert updated["EV01"]["available_seats"] == 60
    assert updated["EV01"]["cancelled_registrations"] == 1


def test_festbot_prompt_has_live_data_and_zero_pii(bot_env):
    res = bot_env["client"].post("/api/festbot/chat", json={"message": "Is EV11 full?"})
    assert res.status_code == 200
    body = res.get_json()
    assert body["grounded"] is True
    assert "FULL" in body["reply"]

    instruction = bot_env["stub"].models.last_kwargs["config"].system_instruction

    # Live aggregate facts MUST be present
    assert "EV11 | Cloud 101 Workshop" in instruction
    assert "FULL (0 seats left)" in instruction
    assert "Full events right now: EV11 Cloud 101 Workshop" in instruction
    assert "Booked seats: 3 (from 1 active registrations" in instruction

    # Personal participant details MUST NEVER be sent to Gemini
    for forbidden in [
        "Ananya Sharma",
        "ananya3@student.test",
        "Siddharth Rao",
        "Pooja Kulkarni",
        "Karan Singh",
        "Null Pointers",
        "U10",
        "U11",
        "U12",
        "R001",
        "R008",
    ]:
        assert forbidden not in instruction, f"PII leaked into Gemini prompt: {forbidden}"


def test_festbot_key_resolution_and_missing_key(bot_env, monkeypatch):
    monkeypatch.delenv("GOOGLE_API_KEY", raising=False)
    monkeypatch.delenv("GEMINI_API_KEY", raising=False)

    missing_bot = FestBotService(db=bot_env["db"])
    assert missing_bot.is_configured() is False

    app = create_app(db_path=bot_env["db_path"], festbot=missing_bot)
    app.config["TESTING"] = True
    res = app.test_client().post("/api/festbot/chat", json={"message": "Hi"})
    assert res.status_code == 500
    assert res.get_json()["code"] == "MISSING_API_KEY"

    monkeypatch.setenv("GEMINI_API_KEY", "fallback-val")
    assert missing_bot._resolve_api_key() == "fallback-val"

    monkeypatch.setenv("GOOGLE_API_KEY", "primary-val")
    assert missing_bot._resolve_api_key() == "primary-val"


def test_festbot_handles_invalid_input_timeout_ratelimit_and_empty_reply(bot_env):
    # Blank message
    empty_res = bot_env["client"].post("/api/festbot/chat", json={"message": "   "})
    assert empty_res.status_code == 400
    assert empty_res.get_json()["code"] == "INVALID_QUESTION"

    # Timeout
    timeout_bot = FestBotService(db=bot_env["db"], client=StubClient(error=TimeoutError("request timed out")))
    app_t = create_app(db_path=bot_env["db_path"], festbot=timeout_bot)
    app_t.config["TESTING"] = True
    res_t = app_t.test_client().post("/api/festbot/chat", json={"message": "Schedule?"})
    assert res_t.status_code == 504
    assert res_t.get_json()["code"] == "AI_TIMEOUT"

    # Rate limit
    rl_bot = FestBotService(db=bot_env["db"], client=StubClient(error=RuntimeError("429 RESOURCE_EXHAUSTED")))
    app_rl = create_app(db_path=bot_env["db_path"], festbot=rl_bot)
    app_rl.config["TESTING"] = True
    res_rl = app_rl.test_client().post("/api/festbot/chat", json={"message": "Schedule?"})
    assert res_rl.status_code == 429
    assert res_rl.get_json()["code"] == "RATE_LIMIT"

    # Empty AI reply
    bad_bot = FestBotService(db=bot_env["db"], client=StubClient(reply_text="   "))
    app_b = create_app(db_path=bot_env["db_path"], festbot=bad_bot)
    app_b.config["TESTING"] = True
    res_b = app_b.test_client().post("/api/festbot/chat", json={"message": "Schedule?"})
    assert res_b.status_code == 502
    assert res_b.get_json()["code"] == "INVALID_AI_RESPONSE"
