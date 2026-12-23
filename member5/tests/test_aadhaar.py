"""Automated pytest tests for FestFlow Phase 3 — Local Aadhaar Document Matching."""

from __future__ import annotations

import io
import sys
from pathlib import Path

import pytest

MEMBER5_DIR = Path(__file__).resolve().parent.parent
if str(MEMBER5_DIR) not in sys.path:
    sys.path.insert(0, str(MEMBER5_DIR))

from aadhaar_verifier import (
    extract_aadhaar_candidates,
    mask_aadhaar,
    normalize_aadhaar_input,
)
from app import create_app
from generate_demo_docs import ALT_NUMBER, DEMO_DIR, MATCH_NUMBER, generate_all


@pytest.fixture(scope="module")
def demo_docs():
    generate_all()
    return DEMO_DIR


@pytest.fixture()
def aadhaar_env(tmp_path: Path):
    db_path = tmp_path / "test_aadhaar.db"
    app = create_app(db_path=db_path)
    app.config["TESTING"] = True
    return {"db_path": db_path, "db": app.config["DB"], "client": app.test_client()}


def _post_pdf(client, registration_id: str, aadhaar_number: str, pdf_path: Path):
    with pdf_path.open("rb") as fh:
        data = {
            "registration_id": registration_id,
            "aadhaar_number": aadhaar_number,
            "document": (io.BytesIO(fh.read()), pdf_path.name),
        }
    return client.post("/api/verify-aadhaar", data=data, content_type="multipart/form-data")


def test_normalization_and_masking():
    assert normalize_aadhaar_input("2345 6789 0123") == "234567890123"
    assert normalize_aadhaar_input("2345-6789-0123") == "234567890123"
    assert mask_aadhaar("234567890123") == "XXXX-XXXX-0123"
    assert extract_aadhaar_candidates("ID: 2345 6789 0123\nPhone: 9876543210") == ["234567890123"]
    # 13-digit number must NOT be sliced into a fake 12-digit Aadhaar
    assert extract_aadhaar_candidates("Ref: 1234567890123") == []


def test_matching_demo_pdf_verifies_and_allows_bound_check_in(aadhaar_env, demo_docs):
    client = aadhaar_env["client"]
    pdf_path = demo_docs / "demo_matching_aadhaar.pdf"

    res = _post_pdf(client, "R006", MATCH_NUMBER, pdf_path)
    assert res.status_code == 200
    body = res.get_json()
    assert body["status"] == "verified"
    assert body["masked_number"] == "XXXX-XXXX-0123"
    assert body["extraction_method"] == "pdf_text"
    # Full 12 digits must never be returned in API response
    assert "234567890123" not in str(body)
    assert "2345 6789 0123" not in str(body)

    token = body["verification_token"]

    # Trying to reuse R006's token on R007 MUST be rejected
    reused = client.post(
        "/api/check-in",
        json={
            "registration_id": "R007",
            "verification_mode": "aadhaar",
            "verification_token": token,
        },
    )
    assert reused.status_code == 403
    assert reused.get_json()["code"] == "VERIFICATION_REQUIRED"

    # Using the token on the bound ticket R006 succeeds
    ok = client.post(
        "/api/check-in",
        json={
            "registration_id": "R006",
            "checked_in_by": "U02",
            "verification_mode": "aadhaar",
            "verification_token": token,
        },
    )
    assert ok.status_code == 200
    assert ok.get_json()["ticket"]["verification_method"] == "aadhaar_doc_match"
    assert ok.get_json()["ticket"]["masked_reference"] == "XXXX-XXXX-0123"

    # SQLite record must NEVER store full Aadhaar digits
    record = aadhaar_env["db"].get_attendance_record("R006")
    assert record["masked_reference"] == "XXXX-XXXX-0123"
    assert "234567890123" not in str(record)

    # Duplicate check-in attempt (even with token) is blocked
    dup = client.post(
        "/api/check-in",
        json={
            "registration_id": "R006",
            "verification_mode": "aadhaar",
            "verification_token": token,
        },
    )
    assert dup.status_code == 403


def test_mismatching_invalid_unreadable_and_ambiguous_rejected(aadhaar_env, demo_docs):
    client = aadhaar_env["client"]

    # 1. Mismatching 12-digit number
    mismatch = _post_pdf(client, "R007", ALT_NUMBER, demo_docs / "demo_matching_aadhaar.pdf")
    assert mismatch.status_code == 422
    assert mismatch.get_json()["code"] == "NUMBER_MISMATCH"

    # 2. Invalid manual number (too short / masked)
    short_num = _post_pdf(client, "R007", "2345 6789", demo_docs / "demo_matching_aadhaar.pdf")
    assert short_num.status_code == 400
    assert short_num.get_json()["code"] == "INVALID_AADHAAR_NUMBER"

    masked_num = _post_pdf(client, "R007", "XXXX XXXX 0123", demo_docs / "demo_matching_aadhaar.pdf")
    assert masked_num.status_code == 400
    assert masked_num.get_json()["code"] == "INVALID_AADHAAR_NUMBER"

    # 3. Unreadable / masked PDF with no 12-digit number
    unreadable = _post_pdf(client, "R007", MATCH_NUMBER, demo_docs / "demo_unreadable_blank.pdf")
    assert unreadable.status_code == 422
    assert unreadable.get_json()["code"] == "UNREADABLE_DOCUMENT"

    # 4. Ambiguous PDF with TWO different 12-digit numbers
    ambiguous = _post_pdf(client, "R007", MATCH_NUMBER, demo_docs / "demo_ambiguous_two_numbers.pdf")
    assert ambiguous.status_code == 422
    assert ambiguous.get_json()["code"] == "AMBIGUOUS_OCR"


def test_alternative_verification_and_unverified_aadhaar_block(aadhaar_env):
    client = aadhaar_env["client"]

    # Aadhaar mode without prior verification token MUST be blocked
    blocked = client.post(
        "/api/check-in",
        json={"registration_id": "R009", "verification_mode": "aadhaar"},
    )
    assert blocked.status_code == 403
    assert blocked.get_json()["code"] == "VERIFICATION_REQUIRED"

    # Alternative ID mode succeeds when valid ID type selected
    alt_ok = client.post(
        "/api/check-in",
        json={
            "registration_id": "R009",
            "verification_mode": "alternative",
            "alternative_method": "College ID",
        },
    )
    assert alt_ok.status_code == 200
    assert alt_ok.get_json()["ticket"]["verification_method"] == "alt:College ID"

    # Duplicate check-in still blocked under alternative mode
    alt_dup = client.post(
        "/api/check-in",
        json={
            "registration_id": "R009",
            "verification_mode": "alternative",
            "alternative_method": "College ID",
        },
    )
    assert alt_dup.status_code == 409
    assert alt_dup.get_json()["code"] == "DUPLICATE_CHECK_IN"


def test_invalid_file_type_and_ocr_status(aadhaar_env):
    client = aadhaar_env["client"]

    status_res = client.get("/api/ocr-status")
    assert status_res.status_code == 200
    assert status_res.get_json()["pdf_text_extraction"] is True

    bad_ext = client.post(
        "/api/verify-aadhaar",
        data={
            "registration_id": "R007",
            "aadhaar_number": MATCH_NUMBER,
            "document": (io.BytesIO(b"hello"), "notes.txt"),
        },
        content_type="multipart/form-data",
    )
    assert bad_ext.status_code == 400
    assert bad_ext.get_json()["code"] == "INVALID_FILE_TYPE"


def test_image_ocr_flow_with_injected_extractor(tmp_path: Path, demo_docs):
    # Verify JPG/PNG upload path end-to-end without requiring Tesseract binary in CI
    def fake_ocr(_path: Path, _ext: str):
        return f"DEMO ID\n{MATCH_NUMBER}", "image_ocr"

    app = create_app(db_path=tmp_path / "ocr.db", document_text_extractor=fake_ocr)
    app.config["TESTING"] = True
    png_path = demo_docs / "demo_matching_aadhaar.png"

    with png_path.open("rb") as fh:
        res = app.test_client().post(
            "/api/verify-aadhaar",
            data={
                "registration_id": "R007",
                "aadhaar_number": MATCH_NUMBER,
                "document": (io.BytesIO(fh.read()), png_path.name),
            },
            content_type="multipart/form-data",
        )
    assert res.status_code == 200
    assert res.get_json()["extraction_method"] == "image_ocr"
    assert res.get_json()["masked_number"] == "XXXX-XXXX-0123"
