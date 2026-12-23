# FestFlow — Member 5 Technical Presentation (3 Slides)

**Presenter:** Nitesh Kumar Mahto  
**Project:** FestFlow – Campus Fest Event Manager (Microland Campus Build Challenge)  
**Module:** Check-in Desk + FestBot AI + Local OCR Document Matching  
**Branch / Commit:** `Nitesh_Microland` / `64a5e37`

---

## Slide 1: Individual Contribution and System Architecture

### Problem Addressed
- Campus fest entry desks face invalid tickets, cancelled passes, duplicate check-ins, and manual spreadsheets that lose sync.
- Participants repeatedly ask organisers about timings, venues, and open seats—especially for team events and full workshops like `EV11 Cloud 101 Workshop`.
- Organisers also need a privacy-safe way to confirm a document number without sending ID files to external AI APIs or storing full Aadhaar digits.

### My Responsibilities (`member5/` — isolated module)
1. **Organiser Check-in Desk:** Real dataset validation (`events.csv`, `users.csv`, `registrations.csv`), team expansion, duplicate/cancellation guards, persistent SQLite attendance, live dashboard.
2. **Participant FestBot:** Real Gemini API assistant grounded strictly in live aggregate DB counts—zero personal participant data sent to the cloud.
3. **Local OCR Document Matching:** Offline 12-digit number matching (PDF text + Tesseract OCR hook), ticket-bound session tokens, alternative ID flow, zero document retention.

### Technology Stack
- **Backend:** Python `3.15.3`, Flask `3.1.3`, SQLite (`sqlite3`)
- **AI:** `google-genai` `3.12.0` (`gemini-3.5-flash-lite`), `python-dotenv` `1.2.4`
- **Local PDF / OCR:** `pypdf` `7.4.2`, `pypdfium2` `5.16.0`, `pillow` `13.0.0`, `pytesseract` `0.3.13`
- **Frontend & Testing:** HTML5, CSS3, Vanilla JS, `pytest` `9.2.0`

### Architecture Diagram
```mermaid
flowchart LR
    UI1["Check-in Desk UI<br/>index.html + checkin.js"]
    UI2["FestBot UI<br/>festbot.html + festbot.js"]
    API["Flask Server<br/>app.py"]
    CS["CheckInService<br/>checkin_service.py"]
    FB["FestBotService<br/>festbot_service.py"]
    AV["Aadhaar Verifier<br/>aadhaar_verifier.py"]
    DB[("SQLite<br/>festflow_checkin.db")]
    CSV["data/*.csv"]
    GEM["Gemini API<br/>(no PII)"]
    LOC["Local PDF / OCR<br/>(temp dir wiped)"]

    UI1 --> API
    UI2 --> API
    API --> CS
    API --> FB
    API --> AV
    CSV --> DB
    CS --> DB
    FB --> DB
    FB --> GEM
    AV --> LOC
```

### Important Implementation Files
- `member5/app.py` — Routes, REST APIs, signed session token binding
- `member5/database.py` — SQLite schema, CSV loader, seat math, migration
- `member5/checkin_service.py` — Validation rules, team expansion, KPIs
- `member5/festbot_service.py` — Gemini grounding & error handling
- `member5/aadhaar_verifier.py` — Local PDF/OCR matching & masking
- `member5/templates/` & `member5/static/` — Responsive UI (zero external CDNs)
- `member5/tests/` — 3 pytest suites (`18` automated tests)

> **60-Second Speaking Script — Slide 1**
> "Hi everyone, I'm Nitesh. For FestFlow, I built the Member 5 module inside an isolated `member5` folder so it stays clean and avoids merge conflicts with my teammates. My module solves three real campus fest problems: fast, reliable ticket check-in; instant participant Q&A with live seat availability; and privacy-safe document number matching. I kept the architecture modular with Flask on the backend, SQLite for local persistence, vanilla HTML/CSS/JS on the frontend, Google's `google-genai` SDK for FestBot, and local Python libraries—`pypdf`, `pypdfium2`, `pillow`, and `pytesseract`—for document checks. Crucially, the data flow separates responsibilities: `CheckInService` handles tickets and attendance, `FestBotService` reads only aggregate event counts before calling Gemini so zero personal data ever leaves the server, and `aadhaar_verifier.py` runs strictly offline inside temporary folders that are deleted immediately."

---

## Slide 2: Technical Implementation

### 1. Ticket Validation & Duplicate Prevention (`checkin_service.py`)
- `normalize_ticket_id()` cleans whitespace/case (`" r008 "` → `"R008"`) and enforces format `^[A-Z0-9][A-Z0-9_-]{1,31}$`.
- `ensure_eligible_for_check_in()` rejects unknown tickets (`404 INVALID_TICKET`), cancelled tickets (`409 CANCELLED_TICKET`), and already-checked-in tickets (`409 DUPLICATE_CHECK_IN`).
- `check_in()` expands `;`-separated `team_member_ids` (e.g., `R008` `"Null Pointers"` → `U10`, `U11`, `U12`) via `get_users_by_ids()`.

### 2. SQLite Attendance Persistence (`database.py`)
- Seeds `events`, `users`, and `registrations` from `data/*.csv` once when empty so check-ins survive page refresh and server restart.
- Enforces duplicate prevention at the **database level** with `UNIQUE NOT NULL` on `attendance.registration_id` (plus `sqlite3.IntegrityError` handling).
- Non-destructive `ALTER TABLE` migration adds `verification_method` and `masked_reference` without losing existing attendance records.

### 3. Seat Calculation Logic (`count_seats_for_registration()`)
- Counts **unique** `;`-separated `team_member_ids` per active registration (`1` if empty for solo).
- Cancelled registrations contribute `0` booked seats (releasing all team seats).
- Verified live numbers:
  - `EV01 CodeSprint 6-Hour Hackathon`: `R008` (`U10;U11;U12`) → **`3` seats booked, `57` left** (of `60`).
  - `EV11 Cloud 101 Workshop`: `5` active solo registrations → **`FULL (0 seats left)`**.

### 4. Gemini API Integration & Live Grounding (`festbot_service.py`)
- Uses `google-genai` (`gemini-3.5-flash-lite`) with `GOOGLE_API_KEY` loaded via `python-dotenv` (fallback: `GEMINI_API_KEY`) and 20s timeout (`types.HttpOptions`).
- `get_public_events()` + `build_system_instruction()` fetch fresh aggregate counts from SQLite on **every** question—never caches stale seats, never sends PII.

### 5. Local OCR Document Number Matching (`aadhaar_verifier.py`)
- `verify_aadhaar_document()` validates type (`.jpg/.jpeg/.png/.pdf`), size (`<= 5 MB`), `%PDF-` header, and Pillow image integrity inside `tempfile.TemporaryDirectory()`.
- `extract_document_text()` uses `pypdf` for digital PDFs and `pypdfium2` + `pytesseract` (Tesseract) for scanned PDFs/images.
- `normalize_aadhaar_input()` + `extract_aadhaar_candidates()` + `hmac.compare_digest()` compare all 12 digits; rejects `0` matches (`UNREADABLE_DOCUMENT`), `>1` distinct matches (`AMBIGUOUS_OCR`), and mismatches (`NUMBER_MISMATCH`).
- Returns masked `XXXX-XXXX-1234` only and issues a single-use Flask session token bound to one exact `registration_id` (10-min TTL).
- *Note: This is **document number matching**, not official UIDAI Aadhaar identity authentication.*

### Actual API Endpoints (`app.py`)
- Pages: `GET /`, `GET /festbot`
- APIs: `GET /api/health`, `GET /api/ocr-status`, `GET /api/dashboard`, `POST /api/check-in`, `POST /api/verify-aadhaar`, `GET /api/festbot/status`, `GET /api/festbot/events`, `POST /api/festbot/chat`

> **60-Second Speaking Script — Slide 2**
> "Here's how the core logic works under the hood. In `checkin_service.py`, `normalize_ticket_id` and `ensure_eligible_for_check_in` validate every ticket against the real CSV dataset, block cancelled or invalid passes, and expand team IDs like `R008` into all three team members. In `database.py`, SQLite enforces a `UNIQUE` constraint on `attendance.registration_id`, so duplicates are impossible even if a user double-clicks or refreshes. For seat math, `count_seats_for_registration` counts every unique team member and excludes cancellations—so `EV01` correctly shows 3 booked and 57 available seats, while `EV11 Cloud 101 Workshop` shows FULL at zero left. FestBot in `festbot_service.py` calls `get_public_events` on every question and feeds only aggregate stats into Gemini's system prompt. Finally, `aadhaar_verifier.py` performs local-only 12-digit document number matching—not official UIDAI authentication—using constant-time comparison and a single-use session token bound strictly to the current ticket."

---

## Slide 3: Testing, Security and Results

### Automated Testing Summary
- **Result:** **18 automated tests passed in 3.59 seconds** (`pytest member5\tests -v`; earlier build run also passed at `3.81s`).
- **`test_checkin.py` (7 tests):** Real dataset load (`15` events, `9` registrations, `EV11` full), home/health routes, valid check-in + persistence across fresh DB, `R008` team expansion, duplicate block (`409`), cancelled rejection (`409`), invalid/empty/bad-format rejection (`404`/`400`).
- **`test_festbot.py` (5 tests):** Navigation & page render, team-size + cancellation seat math, **zero PII leaked to Gemini prompt**, key precedence (`GOOGLE_API_KEY` → `GEMINI_API_KEY`), invalid input (`400`), timeout (`504`), rate limit (`429`), empty reply (`502`).
- **`test_aadhaar.py` (6 tests):** Normalization/masking/13-digit rejection, matching demo PDF + ticket-bound single-use token + masked-only storage, mismatch (`422`), invalid/masked input (`400`), unreadable blank PDF (`422`), ambiguous two-number PDF (`422`), alternative ID mode, unverified Aadhaar block (`403`), invalid extension (`400`), and image OCR flow.

### Live Verification & Error Handling
- **Live FestBot:** `HTTP 200`, `grounded: true` — correctly reported `EV11` as `FULL (0 seats left)` and `EV01` as `3` booked / `57` available.
- **Live Synthetic Doc Matching (`4729 8153 6042`, `DEMO — NOT A REAL ID`):**
  - PDF matching → `HTTP 200` (`XXXX-XXXX-6042`), PDF mismatch → `HTTP 422` (`NUMBER_MISMATCH`).
  - PNG image OCR → `HTTP 503` (`OCR_ENGINE_MISSING`) cleanly reported because `tesseract.exe` is not yet installed on this machine.
- **Structured Error Codes:** `400` bad input/file, `403` missing/expired/invalid verification token, `404` unknown ticket, `409` duplicate/cancelled, `413` >5 MB upload, `422` mismatch/unreadable/ambiguous, `429` rate limit, `502`/`504` AI error/timeout, `503` missing OCR binary.

### Security, Privacy & Contribution
- **API Key Protection:** Loaded from `.env` at runtime, never hardcoded, logged, or exposed in API JSON; `.env` ignored by Git.
- **Document Privacy:** Processed strictly locally inside `tempfile.TemporaryDirectory()` (deleted immediately). Full 12-digit numbers are never stored in SQLite, session, logs, or responses—only `XXXX-XXXX-1234` is retained.
- **GitHub Contribution:** Branch `Nitesh_Microland`, commit `64a5e37` — **23 files added, 4,836 insertions**, cleanly isolated inside `member5/`.
- **Pending Shared Integration:** Swap `CheckInDatabase` to the team's shared database, map the real `status` column for cancellations, hook into shared organiser authentication/RBAC, and install `UB-Mannheim.TesseractOCR` on Windows for live JPG/PNG OCR.

> **60-Second Speaking Script — Slide 3**
> "To prove reliability, I wrote 18 automated pytest tests across all three modules, and all 18 passed in 3.59 seconds. They cover real dataset loading, team-size and cancellation seat math, duplicate and cancelled ticket rejection, FestBot error handling for timeouts and rate limits, and explicit assertions that no personal data ever appears in the Gemini prompt. For security and privacy, API keys stay strictly inside `.env`, uploaded documents are wiped immediately after local processing, and only the masked last four digits are stored in SQLite or shown on screen. I also honestly flag what's still pending: connecting `CheckInDatabase` to the team's shared database, integrating shared organiser login, and installing the Tesseract binary on this PC for JPG/PNG OCR—digital PDF matching already works live. Everything is committed cleanly on branch `Nitesh_Microland` at commit `64a5e37`."

---

## Live Demonstration Sequence (2–3 Minutes)

1. **Show Check-in Desk (`http://127.0.0.1:5000/`):**
   - Point out the KPI cards, `EV11 Cloud 101 Workshop` marked **`FULL (0)`**, and `EV01 CodeSprint` showing **`3 seats (1 reg)` / `57 left`**.
2. **Demonstrate Aadhaar PDF Number Matching (Mismatch → Match):**
   - Select ticket **`R007`**, upload `member5/test_documents/demo_ocr_sample.pdf` (`DEMO — NOT A REAL ID`).
   - Enter wrong number `1111 2222 3333` → click **Verify Document** → show red **`NUMBER_MISMATCH`** alert (Check-in button stays disabled).
   - Enter matching fictional number **`4729 8153 6042`** → click **Verify Document** → show green verified alert with **masked** `XXXX-XXXX-6042` and enabled Check-in button.
3. **Demonstrate Ticket-Binding + Alternative ID:**
   - Change the Ticket ID field from `R007` to `R008` → show verification clears automatically and Check-in disables again.
   - Switch to **No Aadhaar (Alt ID)** (`College ID`) and click **Check In Participant** for `R008` to show all 3 team members (`U10`, `U11`, `U12`) expanded!
4. **Demonstrate Duplicate Rejection & Persistence:**
   - Try checking in **`R008`** a second time → show amber **`Duplicate Check-in Blocked`** alert.
   - Refresh the browser (`F5`) → show attendance remains persisted from SQLite.
5. **Demonstrate FestBot (`http://127.0.0.1:5000/festbot`):**
   - Click *"Is EV11 Cloud 101 Workshop full?"* → confirm live Gemini answer reports `FULL (0 seats left)`.
   - Click *"Open seats in EV01 CodeSprint"* → confirm `3` booked / `57` left.
   - Click *"Out-of-dataset check (parking/food)"* → confirm FestBot refuses to invent facts.

---

## 20 Technical Interview Questions & Beginner-Friendly Answers

1. **Why did you split the code into `app.py`, `database.py`, `checkin_service.py`, `festbot_service.py`, and `aadhaar_verifier.py`?**  
   Separation of concerns makes the code easy to read, test, and swap. For example, when our team finalizes the shared database, we only replace `database.py` without rewriting Flask routes, FestBot, or HTML/JS.

2. **How do you prevent duplicate check-ins reliably?**  
   Two layers: `checkin_service.py` checks `get_attendance_record()` first and returns HTTP `409 DUPLICATE_CHECK_IN`, and SQLite enforces `UNIQUE NOT NULL` on `attendance.registration_id` so even simultaneous double-clicks cannot insert two rows.

3. **What happens if a user refreshes the page after checking someone in?**  
   Attendance is saved to SQLite (`member5/festflow_checkin.db`), not just JavaScript memory. When the page reloads, `checkin.js` calls `GET /api/dashboard` and restores all counts and logs immediately.

4. **How do you handle team registrations like `R008`?**  
   `registrations.csv` stores `team_member_ids` separated by `;` (like `U10;U11;U12`). `checkin_service.py` splits that string and calls `get_users_by_ids()` to show all 3 names, while `count_seats_for_registration()` counts all 3 unique members against event capacity.

5. **Why does `EV01` show `3` booked seats instead of `1`?**  
   Because `R008` is a 3-member team (`U10;U11;U12`). Counting rows would undercount by 2 seats. Counting unique members ensures `available_seats = 60 - 3 = 57`.

6. **How do cancelled tickets affect seat counts?**  
   In `list_events_with_attendance()`, rows with `status == 'cancelled'` are excluded from `booked_participants`, so cancelling a solo ticket frees `1` seat and cancelling a 3-member team frees all `3` seats.

7. **Why did you add a provisional `status` column to SQLite?**  
   The provided `data/registrations.csv` doesn't include a cancellation column yet, so SQLite adds `status DEFAULT 'active'`. That lets our rejection logic and tests work today and map seamlessly once the shared DB adds cancellation status.

8. **How do you stop FestBot from hallucinating wrong seat numbers or fake events?**  
   On every question, `FestBotService.build_system_instruction()` queries live SQLite data, pre-computes exact `available_seats` and `is_full` flags, sets `temperature=0.1`, and instructs Gemini to answer strictly from that snapshot or say it doesn't know.

9. **How do you protect participant privacy when calling Gemini?**  
   `get_public_events()` returns only aggregate event fields (schedule, venue, capacity, booked count, available seats, check-in count). Names, emails, `user_id`, `registration_id`, and team names are never placed in the prompt—and a pytest test enforces this rule.

10. **How are API keys protected?**  
    Keys live in `.env` (git-ignored) and are loaded via `python-dotenv` (`GOOGLE_API_KEY` first, fallback `GEMINI_API_KEY`). They are never hardcoded, logged, or returned in `/api/health` or `/api/festbot/status` (which return only booleans).

11. **What happens if Gemini times out or hits a rate limit?**  
    `FestBotService` configures a 20s `HttpOptions` timeout and classifies errors cleanly: timeouts return `504 AI_TIMEOUT`, rate limits return `429 RATE_LIMIT`, missing/invalid keys return `500`, and empty responses return `502 INVALID_AI_RESPONSE`.

12. **Why is Phase 3 called "document number matching" instead of "Aadhaar authentication"?**  
    Official Aadhaar identity authentication requires UIDAI-authorized APIs and cryptographic checks. Our module only verifies that a manually typed 12-digit number matches digits read locally from an uploaded demo file.

13. **How do you make sure uploaded ID documents are never permanently saved?**  
    `verify_aadhaar_document()` saves the upload inside Python's `tempfile.TemporaryDirectory()` context manager, which deletes the folder and file automatically as soon as the function exits—even if an error occurs.

14. **How are full 12-digit Aadhaar numbers kept out of the database and UI?**  
    Only `mask_aadhaar()` output (`XXXX-XXXX-1234`) is returned by `/api/verify-aadhaar`, displayed in the UI, or saved into `attendance.masked_reference`. Full digits are never logged or stored.

15. **How do you prevent someone from verifying ticket `R007` and reusing that pass for `R008`?**  
    `/api/verify-aadhaar` generates a random `secrets.token_urlsafe(24)` token stored inside the signed Flask session strictly keyed under that exact `registration_id` with a 10-minute expiry. `/api/check-in` verifies both ticket ID and token using `hmac.compare_digest()` and deletes the token immediately after use.

16. **Why do you reject documents with two different 12-digit numbers?**  
    If a scan contains two 12-digit numbers, picking either one risks matching the wrong number. Rejecting with `422 AMBIGUOUS_OCR` avoids guessing and prompts the user for a clearer document.

17. **How does your code handle 13-digit numbers or phone numbers inside a document?**  
    The regex `(?<!\d)(?:\d{12}|\d{4}[\s-]\d{4}[\s-]\d{4})(?!\d)` uses negative lookbehind and lookahead so 10-digit phone numbers don't match and 13+ digit reference IDs aren't sliced into fake 12-digit numbers.

18. **Why do you use `hmac.compare_digest()` instead of `==`?**  
    `hmac.compare_digest()` performs constant-time comparison, which is a security best practice against timing side-channel leaks when comparing sensitive values or tokens.

19. **How do you handle a scanned PDF versus a digital PDF?**  
    `_extract_text_from_pdf()` first extracts embedded text with `pypdf`. If no 12-digit candidate is found (like a scanned PDF), it renders up to 3 pages locally using `pypdfium2` and passes them to Tesseract via `pytesseract`. If `tesseract.exe` isn't installed, it returns a clear `503 OCR_ENGINE_MISSING` with install instructions.

20. **How did you prevent XSS in the frontend and keep tests fast without calling Gemini every run?**  
    In `checkin.js` and `festbot.js`, all API/user text is inserted via `textContent` rather than `innerHTML`. In pytest, `FestBotService` accepts an injected `client` stub and `create_app()` accepts a temporary SQLite `db_path`, so all 18 tests run deterministically in ~3.6 seconds without touching production data or API quota.
