# Development Prompt Log — Member 5 (`member5/`)

**Contributor:** Nitesh Kumar Mahto  
**Branch:** `Nitesh_Microland` | **Commit:** `64a5e37`

> [!NOTE]
> This log records only the **actual prompts used during the FestFlow build in this assistant session** (Phases 1–3, synthetic OCR test document generation, and this documentation/presentation task). Earlier external or offline prompts outside this session are not available here and have not been invented.

---

## Prompt 1 — Phase 1: Check-in Desk
- **User Prompt Summary:** Implement Phase 1 (Check-in Desk) inside `C:\Users\SHREYA\OneDrive\Documents\Microland_project_code\member5\` on branch `Nitesh_Microland` using Python/Flask, SQLite, HTML/CSS/JS, and the real CSV files in `data/`. Requirements: ticket validation, invalid/cancelled rejection, duplicate prevention, SQLite persistence, live total and event-wise counts, clear success/error messages, persistence after refresh, modular files, no touching teammates' files, no auto-commit.
- **Purpose:** Build a working organiser check-in desk independent of the unfinalized shared team database.
- **AI-Generated Code Reviewed:**
  - `member5/database.py` — Verified exact CSV column names (`event_id`, `event_name`, `category`, `date`, `start_time`, `end_time`, `venue`, `capacity`, `team_size_min`, `team_size_max`, `fee_inr`, `user_id`, `role`, `name`, `email`, `registration_id`, `team_name`, `team_member_ids`, `registered_on`). Added provisional `status` column (defaults to `'active'`) because `registrations.csv` has no cancellation column.
  - `member5/checkin_service.py` — Reviewed normalization, regex check, cancellation/duplicate guards, and semicolon-delimited team member expansion for `R008` (`Null Pointers`, `U10;U11;U12`).
  - `member5/app.py`, `member5/templates/index.html`, `member5/static/styles.css`, `member5/static/checkin.js` — Reviewed REST endpoints, responsive UI, safe `textContent` rendering, and quick-pick demo buttons.
  - `member5/tests/test_checkin.py` — Reviewed 7 pytest cases covering real dataset counts, `EV11` full capacity, persistence across fresh DB connections, team expansion, duplicates, cancellations, and invalid IDs.
- **Validation & Results:** `node --check` passed on `checkin.js`, CSS braces balanced (`78/78`), `pytest` passed `7/7` in `1.21s`, and live HTTP smoke tests on `http://127.0.0.1:5000` returned `200` on `/`, `/api/health`, `/api/dashboard`, `404` on `R999`, and `400` on empty input.

---

## Prompt 2 — Phase 2: FestBot AI Assistant
- **User Prompt Summary:** Add Phase 2 (FestBot AI Assistant) inside the existing `member5/` Flask app while preserving Phase 1. Add a chatbot page and navigation between Check-in Desk and FestBot. Use `google-genai`, load `GOOGLE_API_KEY` from root `.env` (fallback to `GEMINI_API_KEY`), test a real Gemini API call, fetch live event/registration data on every question, calculate available seats including team sizes and cancellations, verify `EV11 Cloud 101 Workshop` is full, handle timeouts/rate limits/invalid responses, and send **zero personal participant information** to Gemini.
- **Purpose:** Give participants an accurate, grounded, privacy-safe AI chatbot answering live festival queries.
- **AI-Generated Code Reviewed:**
  - `member5/festbot_service.py` — Reviewed `GOOGLE_API_KEY` → `GEMINI_API_KEY` precedence, `HttpOptions(timeout=20_000)`, error classification (`400`, `429`, `500`, `502`, `504`), and `get_public_events()` ensuring zero PII enters the Gemini prompt.
  - `member5/database.py` — Updated `list_events_with_attendance()` with `count_seats_for_registration()` to count unique `;`-separated team members (`EV01`: `3/60`, `57` left) and exclude cancelled registrations.
  - `member5/app.py`, `member5/templates/festbot.html`, `member5/static/festbot.js`, navigation updates in `index.html` and `styles.css`.
  - `member5/tests/test_festbot.py` — Reviewed 5 tests including explicit assertions that participant names, emails, user IDs, registration IDs, and team names never appear in the Gemini `system_instruction`.
- **Errors Encountered & Resolved:**
  1. **`test_home_and_health_endpoints` assertion failure:** Expected old module string `"member5-phase1-checkin-desk"` after `/api/health` was updated to `"member5-checkin-and-festbot"`. Updated assertion in `member5/tests/test_checkin.py`.
  2. **Stale Flask processes on port `5000`:** Calling `GET /festbot` initially hit an older Phase 1 process (`HTML len=9189`) still bound on Windows due to Python launcher child processes and `SO_REUSEADDR`. Identified owning PIDs via `Get-NetTCPConnection` / `Win32_Process`, stopped stale PIDs, and restarted cleanly using the direct Python executable.
- **Validation & Results:** `pytest` passed `12/12` in `2.23s`. Live Gemini call returned `HTTP 200`, `grounded: true`, identifying `EV11` as `FULL (0 seats left)` and `EV01` as `3` booked / `57` available out of `60`.

---

## Prompt 3 — Phase 3: Local Aadhaar Document Number Matching
- **User Prompt Summary:** Add Phase 3 (Aadhaar document number matching) inside `member5/`. Frontend: 12-digit input, drag-and-drop upload (JPG/JPEG/PNG/PDF), Verify Document button, loading spinner, green/red alerts, block check-in until matched, alternative ID option for participants without Aadhaar. Backend: local OCR/PDF extraction, exact 12-digit normalized match, reject mismatch/invalid/unreadable/ambiguous results, never guess digits, bind verification to ticket and session, never send documents/numbers to Gemini, delete temp files, mask displayed numbers, check OCR installation, update `requirements.txt`, generate synthetic `DEMO` documents, and run regression tests.
- **Purpose:** Add privacy-preserving local document number matching to the Check-in Desk workflow without storing documents or full ID numbers.
- **AI-Generated Code Reviewed:**
  - `member5/aadhaar_verifier.py` — Reviewed extension/size/magic-byte validation, `tempfile.TemporaryDirectory()` cleanup, `pypdf` digital PDF extraction, `pypdfium2` + `pytesseract` fallback, strict boundary regex (`(?<!\d)(?:\d{12}|\d{4}[\s-]\d{4}[\s-]\d{4})(?!\d)`), ambiguity check (`0` or `>1` distinct numbers rejected), `hmac.compare_digest()`, and `mask_aadhaar()`.
  - `member5/app.py` — Reviewed `POST /api/verify-aadhaar`, `GET /api/ocr-status`, `MAX_CONTENT_LENGTH = 5 MB`, `413` handler, and single-use session token bound to `registration_id` with 10-minute TTL.
  - `member5/database.py` — Reviewed non-destructive `ALTER TABLE attendance ADD COLUMN` migration preserving existing check-ins.
  - `member5/static/checkin.js` & `member5/templates/index.html` — Reviewed drag-and-drop logic, button-lock state, ticket-change reset, and disclaimer text.
  - `member5/generate_demo_docs.py` & `member5/tests/test_aadhaar.py` — Reviewed synthetic fixtures and 6 automated tests.
- **Errors Encountered & Resolved:**
  1. **Missing first argument in `showBanner()` call (`checkin.js`):** Caught during review on the check-in error branch (`showBanner(isWarn ? ...)` instead of `showBanner(feedbackBox, isWarn ? ...)`). Fixed immediately before running browser checks.
  2. **`KeyError: 'masked_reference'` in `test_matching_demo_pdf_verifies_and_allows_bound_check_in`:** `database.py`'s `get_attendance_record()` `SELECT` statement omitted the two newly migrated columns (`verification_method`, `masked_reference`). Updated the `SELECT` query; test passed immediately afterward.
  3. **`test_home_and_health_endpoints` module name update:** Updated expected string to `"member5-checkin-festbot-aadhaar"` and checked `"ocr" in health`.
  4. **Local Tesseract binary not installed:** Detected `tesseract.exe` absent on Windows; reported exact `winget install --id UB-Mannheim.TesseractOCR -e` command and returned clean `HTTP 503 OCR_ENGINE_MISSING` instead of faking OCR results.
- **Validation & Results:** `node --check` passed on both JS files, CSS braces balanced (`134/134`), `pytest` passed `18/18` (`3.81s` during build; `3.59s` on final verified run), and live `/api/dashboard` confirmed existing check-in (`total_checked_in: 1`) persisted intact across migration.

---

## Prompt 4 — Synthetic OCR Test Document Generation & Live Verification
- **User Prompt Summary:** Generate a synthetic OCR test document containing a fictional 12-digit number marked `DEMO — NOT A REAL ID` (no real personal info or official Aadhaar layout), save inside `member5/test_documents/`, verify whether Tesseract is installed, and test both matching and mismatching numbers reporting actual results.
- **Purpose:** Provide clean, safe demo files and confirm real backend behavior honestly.
- **Artifacts Created:** `member5/test_documents/demo_ocr_sample.png` and `member5/test_documents/demo_ocr_sample.pdf` (fictional number: `4729 8153 6042`).
- **Actual Live Results (Ticket `R007`, not checked in):**
  - `demo_ocr_sample.pdf` + `4729 8153 6042` → `HTTP 200` (`status: "verified"`, `extraction_method: "pdf_text"`, `masked_number: "XXXX-XXXX-6042"`).
  - `demo_ocr_sample.pdf` + `1111 2222 3333` → `HTTP 422` (`NUMBER_MISMATCH`).
  - `demo_ocr_sample.png` + either number → `HTTP 503` (`OCR_ENGINE_MISSING`, because `tesseract.exe` is not installed yet).

---

## Prompt 5 — Technical Documentation & 3-Slide Presentation Prep
- **User Prompt Summary:** Inspect actual `member5/` source files and commit `64a5e37`, then create `member5/README.md`, `member5/PROMPTS.md`, and `member5/PRESENTATION.md` with exact 3-slide content, 60-second speaking scripts, 20 interview Q&As, and a live demo sequence without modifying application code or committing.
- **Purpose:** Prepare concise, accurate documentation and presentation material grounded strictly in implemented code and verified test output.
