"""Flask server for FestFlow Member 5:
- Phase 1: Organiser Check-in Desk
- Phase 2: FestBot AI Assistant (Gemini, zero PII)
- Phase 3: Local Aadhaar document number matching (zero external APIs, zero storage)
"""

from __future__ import annotations

import hmac
import os
import secrets
import sys
import time
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

from flask import Flask, jsonify, render_template, request, session
from werkzeug.exceptions import RequestEntityTooLarge

MEMBER5_DIR = Path(__file__).resolve().parent
if str(MEMBER5_DIR) not in sys.path:
    sys.path.insert(0, str(MEMBER5_DIR))

from aadhaar_verifier import (
    MAX_UPLOAD_BYTES,
    AadhaarVerificationError,
    get_ocr_capabilities,
    verify_aadhaar_document,
)
from checkin_service import CheckInError, CheckInService
from database import (
    DEFAULT_DB_PATH,
    DEFAULT_EVENTS_CSV,
    DEFAULT_REGISTRATIONS_CSV,
    DEFAULT_USERS_CSV,
    CheckInDatabase,
)
from festbot_service import FestBotError, FestBotService

VERIFICATION_TTL_SECONDS = 600  # 10 minutes
ALLOWED_ALT_METHODS = {
    "College ID",
    "Passport",
    "Driving License",
    "Voter ID",
    "Other Govt ID",
}


def create_app(
    db_path: str | Path | None = None,
    events_csv: str | Path | None = None,
    users_csv: str | Path | None = None,
    registrations_csv: str | Path | None = None,
    festbot: FestBotService | None = None,
    document_text_extractor: Any | None = None,
) -> Flask:
    """Create and configure the modular Member 5 Flask application."""
    app = Flask(
        __name__,
        template_folder=str(MEMBER5_DIR / "templates"),
        static_folder=str(MEMBER5_DIR / "static"),
    )

    # Signed session key for ticket-bound verification tokens
    app.config["SECRET_KEY"] = os.getenv("FLASK_SECRET_KEY") or secrets.token_hex(32)
    app.config["MAX_CONTENT_LENGTH"] = MAX_UPLOAD_BYTES
    app.config["SESSION_COOKIE_HTTPONLY"] = True
    app.config["SESSION_COOKIE_SAMESITE"] = "Lax"

    db = CheckInDatabase(db_path or os.getenv("FESTFLOW_DB_PATH") or DEFAULT_DB_PATH)
    db.setup(
        events_csv=events_csv or DEFAULT_EVENTS_CSV,
        users_csv=users_csv or DEFAULT_USERS_CSV,
        registrations_csv=registrations_csv or DEFAULT_REGISTRATIONS_CSV,
    )

    checkin_service = CheckInService(db)
    bot_service = festbot if festbot is not None else FestBotService(db)

    app.config["DB"] = db
    app.config["CHECKIN_SERVICE"] = checkin_service
    app.config["FESTBOT_SERVICE"] = bot_service
    app.config["DOC_EXTRACTOR"] = document_text_extractor

    @app.errorhandler(RequestEntityTooLarge)
    def handle_too_large(_err: RequestEntityTooLarge) -> Any:
        return (
            jsonify(
                {
                    "error": "Uploaded file exceeds the 5 MB size limit.",
                    "code": "FILE_TOO_LARGE",
                }
            ),
            413,
        )

    # ------------------------------------------------------------
    # Pages
    # ------------------------------------------------------------
    @app.get("/")
    def index() -> str:
        return render_template("index.html", active_page="checkin")

    @app.get("/festbot")
    def festbot_page() -> str:
        return render_template("festbot.html", active_page="festbot")

    # ------------------------------------------------------------
    # Health & OCR Capability Status
    # ------------------------------------------------------------
    @app.get("/api/health")
    def health() -> Any:
        return jsonify(
            {
                "status": "ok",
                "module": "member5-checkin-festbot-aadhaar",
                "storage": "local_sqlite",
                "dataset": "project_data_csv",
                "festbot_configured": bot_service.is_configured(),
                "festbot_model": bot_service.model,
                "ocr": get_ocr_capabilities(),
            }
        )

    @app.get("/api/ocr-status")
    def ocr_status() -> Any:
        return jsonify(get_ocr_capabilities())

    # ------------------------------------------------------------
    # Phase 3: Local Aadhaar Document Number Matching
    # (Bound strictly to current ticket_id + Flask session; NO full number stored)
    # ------------------------------------------------------------
    @app.post("/api/verify-aadhaar")
    def verify_aadhaar() -> Any:
        raw_ticket = request.form.get("registration_id") or request.form.get("ticket_id") or ""
        manual_number = request.form.get("aadhaar_number", "")
        document_file = request.files.get("document")

        try:
            registration = checkin_service.ensure_eligible_for_check_in(raw_ticket)
        except CheckInError as err:
            return jsonify({"error": err.message, "code": err.code, "details": err.details}), err.status_code

        ticket_id = registration["registration_id"]

        try:
            match_result = verify_aadhaar_document(
                manual_number=manual_number,
                file_storage=document_file,
                text_extractor=app.config["DOC_EXTRACTOR"],
            )
        except AadhaarVerificationError as err:
            return jsonify({"error": err.message, "code": err.code}), err.status_code

        token = secrets.token_urlsafe(24)
        verified_at = datetime.now(timezone.utc).isoformat(timespec="seconds")

        verifications = dict(session.get("aadhaar_verifications") or {})
        verifications[ticket_id] = {
            "token": token,
            "masked_number": match_result["masked_number"],
            "extraction_method": match_result["extraction_method"],
            "verified_at": verified_at,
            "expires_at": time.time() + VERIFICATION_TTL_SECONDS,
        }
        session["aadhaar_verifications"] = verifications

        return (
            jsonify(
                {
                    "status": "verified",
                    "registration_id": ticket_id,
                    "verification_token": token,
                    "masked_number": match_result["masked_number"],
                    "extraction_method": match_result["extraction_method"],
                    "verified_at": verified_at,
                    "disclaimer": match_result["disclaimer"],
                    "message": (
                        f"Document number match succeeded for {ticket_id} "
                        f"({match_result['masked_number']}). Ready to check in."
                    ),
                }
            ),
            200,
        )

    # ------------------------------------------------------------
    # Phase 1 Check-in Desk API (+ Phase 3 verification enforcement)
    # ------------------------------------------------------------
    @app.get("/api/dashboard")
    def dashboard() -> Any:
        return jsonify(checkin_service.get_dashboard())

    @app.post("/api/check-in")
    def check_in() -> Any:
        payload = request.get_json(silent=True)
        if not isinstance(payload, dict):
            return (
                jsonify(
                    {
                        "error": "Request body must be valid JSON with a 'registration_id' field.",
                        "code": "INVALID_JSON",
                    }
                ),
                400,
            )

        raw_ticket = payload.get("registration_id")
        if raw_ticket is None:
            raw_ticket = payload.get("ticket_id")

        checked_in_by = payload.get("checked_in_by", "U02")
        verification_mode = str(payload.get("verification_mode") or "").strip().lower()

        verification_method = "desk_manual"
        masked_reference = ""
        consume_ticket_id: str | None = None

        if verification_mode == "aadhaar":
            try:
                normalized_ticket = checkin_service.normalize_ticket_id(raw_ticket)
            except CheckInError as err:
                return jsonify({"error": err.message, "code": err.code}), err.status_code

            provided_token = str(payload.get("verification_token") or "").strip()
            verifications = dict(session.get("aadhaar_verifications") or {})
            record = verifications.get(normalized_ticket)

            if not record or not provided_token:
                return (
                    jsonify(
                        {
                            "error": "Aadhaar document number matching must succeed for this exact Ticket ID before check-in.",
                            "code": "VERIFICATION_REQUIRED",
                        }
                    ),
                    403,
                )

            if time.time() > float(record.get("expires_at", 0)):
                verifications.pop(normalized_ticket, None)
                session["aadhaar_verifications"] = verifications
                return (
                    jsonify(
                        {
                            "error": "Verification for this ticket has expired. Please verify the document again.",
                            "code": "VERIFICATION_EXPIRED",
                        }
                    ),
                    403,
                )

            if not hmac.compare_digest(str(record.get("token", "")), provided_token):
                return (
                    jsonify(
                        {
                            "error": "Verification token does not match this ticket or session.",
                            "code": "VERIFICATION_INVALID",
                        }
                    ),
                    403,
                )

            verification_method = "aadhaar_doc_match"
            masked_reference = str(record.get("masked_number", ""))
            consume_ticket_id = normalized_ticket

        elif verification_mode == "alternative":
            alt_method = str(payload.get("alternative_method") or "").strip()
            if alt_method not in ALLOWED_ALT_METHODS:
                return (
                    jsonify(
                        {
                            "error": "Please select a valid alternative verification ID type.",
                            "code": "INVALID_ALT_METHOD",
                        }
                    ),
                    400,
                )
            verification_method = f"alt:{alt_method}"
            masked_reference = "Visual check"

        elif verification_mode not in ("", "direct"):
            return (
                jsonify(
                    {
                        "error": "Invalid verification_mode supplied.",
                        "code": "INVALID_VERIFICATION_MODE",
                    }
                ),
                400,
            )

        try:
            result = checkin_service.check_in(
                raw_ticket,
                checked_in_by=checked_in_by,
                verification_method=verification_method,
                masked_reference=masked_reference,
            )
        except CheckInError as err:
            return (
                jsonify(
                    {
                        "error": err.message,
                        "code": err.code,
                        "details": err.details,
                    }
                ),
                err.status_code,
            )

        # Consume single-use verification token after successful check-in
        if consume_ticket_id:
            verifications = dict(session.get("aadhaar_verifications") or {})
            verifications.pop(consume_ticket_id, None)
            session["aadhaar_verifications"] = verifications

        return jsonify(result), 200

    # ------------------------------------------------------------
    # Phase 2 FestBot AI Assistant API (zero PII sent to Gemini)
    # ------------------------------------------------------------
    @app.get("/api/festbot/status")
    def festbot_status() -> Any:
        return jsonify(
            {
                "configured": bot_service.is_configured(),
                "model": bot_service.model,
                "pii_shared": False,
            }
        )

    @app.get("/api/festbot/events")
    def festbot_events() -> Any:
        events = bot_service.get_public_events()
        full_events = [ev["event_id"] for ev in events if ev["is_full"]]
        return jsonify(
            {
                "events": events,
                "full_event_ids": full_events,
                "total_available_seats": sum(ev["available_seats"] for ev in events),
            }
        )

    @app.post("/api/festbot/chat")
    def festbot_chat() -> Any:
        payload = request.get_json(silent=True)
        if not isinstance(payload, dict):
            return (
                jsonify(
                    {
                        "error": "Request body must be valid JSON with a 'message' field.",
                        "code": "INVALID_JSON",
                    }
                ),
                400,
            )

        try:
            result = bot_service.ask(payload.get("message"))
            return jsonify(result), 200
        except FestBotError as err:
            return jsonify({"error": err.message, "code": err.code}), err.status_code

    return app


app = create_app()

if __name__ == "__main__":
    port = int(os.getenv("PORT", "5000"))
    app.run(host="127.0.0.1", port=port, debug=False)
