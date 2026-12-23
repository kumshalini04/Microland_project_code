# FestFlow — Member 5: Check-in Desk + FestBot + OCR Document Matching

**Contributor:** Nitesh Kumar Mahto  
**Project:** FestFlow – Campus Fest Event Manager (Microland Campus Build Challenge)  
**Git Branch:** `Nitesh_Microland`  
**Commit:** `64a5e37` (`Implement FestFlow Check-in Desk, FestBot AI and OCR verification`)

> [!IMPORTANT]
> **Verification Disclaimer:** Phase 3 implements **local document number matching** (comparing a manually entered 12-digit number against digits extracted locally from an uploaded file). It is **not** official UIDAI Aadhaar identity authentication.

---

## 1. Individual Contribution

All Member 5 work is organized inside `member5/` to stay isolated from teammates' modules and minimize merge conflicts:

- **Phase 1 — Organiser Check-in Desk:** Ticket ID validation against the real `data/*.csv` dataset, cancellation and duplicate check-in prevention, team-member expansion (`team_member_ids` separated by `;`), SQLite attendance persistence, live KPI totals, registration lookup table, and filterable event-wise attendance table across all 15 FestFlow events.
- **Phase 2 — FestBot AI Assistant:** Real Gemini API integration (`google-genai` SDK) grounded in live aggregate SQLite data fetched on every question, accurate team-size and cancellation seat math, strict privacy protection (zero personal participant data sent to Gemini), loading/typing indicators, and clear error handling for timeouts, rate limits, auth failures, and empty replies.
- **Phase 3 — Local OCR Document Number Matching:** Local-only document verification supporting digital PDFs (`pypdf`), scanned PDFs (`pypdfium2` + Tesseract), and JPG/JPEG/PNG images (`pillow` + `pytesseract`), normalizing and comparing all 12 digits with `hmac.compare_digest`, binding single-use verification tokens to the exact ticket and Flask session, providing an alternative visual ID option for participants without Aadhaar, and keeping zero uploaded files or full Aadhaar numbers on disk.

---

## 2. Technology Stack

| Layer | Technology | Version | Purpose |
|---|---|---|---|
| Runtime | Python | `3.15.3` | Backend application & tests |
| Web Framework | Flask | `3.1.3` | Routes, REST APIs, templates, signed sessions |
| Database | SQLite (`sqlite3`) | Python stdlib | Local persistent storage (`member5/festflow_checkin.db`) |
| AI SDK | `google-genai` | `3.12.0` | FestBot (`gemini-3.5-flash-lite`) |
| Env Loading | `python-dotenv` | `1.2.4` | Loads `GOOGLE_API_KEY` / `GEMINI_API_KEY` from `.env` |
| PDF Extraction | `pypdf` | `7.4.2` | Embedded text extraction from digital PDFs |
| PDF Rendering | `pypdfium2` | `5.16.0` | Rasterizes scanned PDF pages locally for OCR |
| Image Handling | `pillow` | `13.0.0` | Image integrity validation & grayscale/contrast prep |
| OCR Wrapper | `pytesseract` | `0.3.13` | Python wrapper for local Tesseract-OCR binary |
| Demo Doc Gen | `reportlab` | `5.2.0` | Generates synthetic `DEMO — NOT A REAL ID` PDFs |
| Testing | `pytest` | `9.2.0` | Automated unit & API integration tests |
| Frontend | HTML5 / CSS3 / Vanilla JS | — | Responsive UI with zero external CDN dependencies |

---

## 3. System Architecture

```mermaid
flowchart LR
    Org["Organiser Browser<br/>(Check-in Desk)"]
    Part["Participant Browser<br/>(FestBot)"]
    App["Flask Server<br/>member5/app.py"]
    Svc["CheckInService<br/>checkin_service.py"]
    Bot["FestBotService<br/>festbot_service.py"]
    OCR["Aadhaar Verifier<br/>aadhaar_verifier.py"]
    DB[("SQLite<br/>festflow_checkin.db")]
    CSV["Real Dataset<br/>data/*.csv"]
    Gem["Google Gemini API<br/>(aggregate stats only)"]
    LocalOCR["Local pypdf / pypdfium2 / Tesseract<br/>(temp dir, auto-deleted)"]

    Org --> App
    Part --> App
    App --> Svc
    App --> Bot
    App --> OCR
    CSV -->|"Seed once if empty"| DB
    Svc --> DB
    Bot -->|"Read live counts only"| DB
    Bot -->|"NO PII sent"| Gem
    OCR -->|"100% local"| LocalOCR
```

---

## 4. File Structure

```text
Microland_project_code/
├── data/                                    # Shared real FestFlow CSV dataset (read-only)
│   ├── events.csv                           # 15 events (12–14 Feb 2027)
│   ├── users.csv                            # 2 organisers + 18 participants
│   ├── registrations.csv                    # 9 seeded registrations (R001–R009)
│   └── README.txt
└── member5/
    ├── app.py                               # Flask app factory, pages, REST APIs, session binding
    ├── database.py                          # SQLite schema, CSV seeding, migration, seat math
    ├── checkin_service.py                   # Ticket validation, team expansion, dashboard KPIs
    ├── festbot_service.py                   # Gemini integration, PII-free grounding, error mapping
    ├── aadhaar_verifier.py                  # Local PDF/OCR extraction, normalization, masking
    ├── generate_demo_docs.py                # Synthetic DEMO document generator
    ├── requirements.txt                     # Python package list
    ├── .gitignore                           # Ignores *.db, __pycache__/, .pytest_cache/, .env
    ├── templates/
    │   ├── index.html                       # Check-in Desk + Identity Verification UI
    │   └── festbot.html                     # FestBot AI Assistant chat UI
    ├── static/
    │   ├── styles.css                       # Shared responsive CSS theme
    │   ├── checkin.js                       # Check-in Desk + drag-drop verification JS
    │   └── festbot.js                       # FestBot chat + live snapshot sidebar JS
    ├── demo_docs/                           # Synthetic test PDFs & PNG (DEMO — NOT A REAL ID)
    ├── test_documents/                      # Synthetic OCR sample PDF & PNG (4729 8153 6042)
    └── tests/
        ├── test_checkin.py                  # 7 Phase 1 tests
        ├── test_festbot.py                  # 5 Phase 2 tests
        └── test_aadhaar.py                  # 6 Phase 3 tests
```

---

## 5. Actual API Endpoints (`member5/app.py`)

### Pages
| Method | Route | Description |
|---|---|---|
| `GET` | `/` | Renders `templates/index.html` (Check-in Desk + Aadhaar verification) |
| `GET` | `/festbot` | Renders `templates/festbot.html` (FestBot AI Assistant) |

### REST APIs
| Method | Route | Purpose | Key Status Codes |
|---|---|---|---|
| `GET` | `/api/health` | Module status, storage type, FestBot configured flag, OCR capabilities | `200` |
| `GET` | `/api/ocr-status` | Local PDF/image/Tesseract availability flags | `200` |
| `GET` | `/api/dashboard` | Summary KPIs, organisers, 15 events, 9+ registrations, recent check-ins | `200` |
| `POST` | `/api/check-in` | Validates ticket & verification mode (`aadhaar`, `alternative`, or direct) and persists attendance | `200`, `400`, `403`, `404`, `409` |
| `POST` | `/api/verify-aadhaar` | Multipart upload (`registration_id`, `aadhaar_number`, `document`); runs local extraction & exact 12-digit match, returns masked number + single-use session token | `200`, `400`, `404`, `409`, `413`, `422`, `503` |
| `GET` | `/api/festbot/status` | Returns `{configured, model, pii_shared: false}` (never exposes key) | `200` |
| `GET` | `/api/festbot/events` | Aggregate event availability, `full_event_ids`, `total_available_seats` | `200` |
| `POST` | `/api/festbot/chat` | Sends `{message}` to Gemini with fresh live aggregate event snapshot | `200`, `400`, `429`, `500`, `502`, `504` |

---

## 6. Database Structure (`member5/database.py`)

Local SQLite file: `member5/festflow_checkin.db` (ignored by `member5/.gitignore`).

- **`events`** (seeded from `data/events.csv`):  
  `event_id` (PK), `event_name`, `category`, `date`, `start_time`, `end_time`, `venue`, `capacity`, `team_size_min`, `team_size_max`, `fee_inr`
- **`users`** (seeded from `data/users.csv`):  
  `user_id` (PK), `role`, `name`, `email`
- **`registrations`** (seeded from `data/registrations.csv`):  
  `registration_id` (PK), `event_id` (FK), `user_id` (FK), `team_name`, `team_member_ids`, `registered_on`, **`status`** (provisional column defaulting to `'active'` because `registrations.csv` has no status column yet)
- **`attendance`** (persistent check-in log):  
  `attendance_id` (PK AUTOINCREMENT), **`registration_id` (`UNIQUE NOT NULL`, FK)**, `event_id` (FK), `checked_in_at` (UTC ISO-8601), `checked_in_by`, `verification_method`, `masked_reference`

---

## 7. Business Rules

1. **Ticket validation (`checkin_service.py`):** Normalizes input (`strip().upper()`), validates regex `^[A-Z0-9][A-Z0-9_-]{1,31}$`, rejects missing tickets (`404 INVALID_TICKET`).
2. **Cancellation rejection:** Any registration with `status == 'cancelled'` is blocked (`409 CANCELLED_TICKET`).
3. **Duplicate check-in prevention:** Enforced both in `ensure_eligible_for_check_in()` and at the SQLite layer via `UNIQUE` constraint on `attendance.registration_id` (`409 DUPLICATE_CHECK_IN`).
4. **Team expansion:** `R008` (`Null Pointers`) splits `team_member_ids` (`U10;U11;U12`) and resolves all 3 member names/emails from `users`.
5. **Accurate seat calculation (`count_seats_for_registration()`):**
   - Solo registration (empty `team_member_ids`) = `1` seat.
   - Team registration = count of **unique** non-empty user IDs separated by `;` (so `R008` consumes `3` seats in `EV01`: `3/60` booked, **`57` left**).
   - Cancelled registrations contribute `0` booked seats (releasing all their team's seats).
   - `available_seats = max(capacity - booked_participants, 0)`. `EV11` (`Cloud 101 Workshop`) has capacity `5` and `5` active solo registrations → **`FULL (0 seats left)`**.
6. **Ticket- and session-bound Aadhaar matching:** Successful match in `/api/verify-aadhaar` stores a random 24-byte token in the signed Flask session bound to that exact `registration_id` (10-minute TTL). Check-in in `aadhaar` mode rejects missing/expired/mismatched tokens (`403`) and consumes the token on success so it cannot be reused.
7. **Alternative verification:** Participants without Aadhaar can check in using `alternative` mode (`College ID`, `Passport`, `Driving License`, `Voter ID`, or `Other Govt ID`).

---

## 8. Installation and Execution Commands (PowerShell)

```powershell
# 1. Navigate to project root
Set-Location "C:\Users\SHREYA\OneDrive\Documents\Microland_project_code"

# 2. Install Python dependencies (activate your .venv first if using one)
python -m pip install -r member5\requirements.txt

# 3. Run automated tests
python -m pytest member5\tests -v

# 4. Launch the Flask application (Check-in Desk + FestBot + Aadhaar Verification)
python -m flask --app member5/app:app run --host 127.0.0.1 --port 5000 --no-reload
```

Open in your browser:
- **Check-in Desk + Verification:** `http://127.0.0.1:5000/`
- **FestBot AI Assistant:** `http://127.0.0.1:5000/festbot`

---

## 9. Google API Configuration (FestBot)

In the project root `.env` file (never commit `.env`):
```env
GOOGLE_API_KEY=your_api_key_here
```
- `festbot_service.py` loads `GOOGLE_API_KEY` from the root `.env` via `python-dotenv` (`override=False`), falling back to `GEMINI_API_KEY` if `GOOGLE_API_KEY` is unset.
- Optional override: `GEMINI_MODEL=gemini-3.5-flash-lite` (default model used).
- API keys are never returned by `/api/health`, `/api/festbot/status`, or logged.

---

## 10. Tesseract-OCR Installation (Windows)

Digital PDFs work out of the box via `pypdf`. To enable **JPG / JPEG / PNG image OCR** and **scanned PDF OCR** locally:

```powershell
winget install --id UB-Mannheim.TesseractOCR -e
```
Restart the Flask server afterward. `find_tesseract_executable()` automatically checks `PATH`, `C:\Program Files\Tesseract-OCR\tesseract.exe`, `C:\Program Files (x86)\Tesseract-OCR\tesseract.exe`, and `%LOCALAPPDATA%\Programs\Tesseract-OCR\tesseract.exe`.

---

## 11. Testing Results

- **Automated pytest suite:** **18 passed in 3.59s** (also verified at `3.81s` during implementation run):
  - `test_checkin.py` (7 tests): real dataset load (`15` events, `9` registrations, `EV11` full), health/home, valid check-in + SQLite persistence, `R008` team expansion, duplicate block (`409`), cancelled ticket block (`409`), invalid/empty/bad format rejection (`404`/`400`).
  - `test_festbot.py` (5 tests): navigation & page render, team-size & cancellation seat math (`EV01`: `3/60`, cancels to `0/60`; `EV11`: `5/5 FULL`), **zero PII in Gemini prompt**, key precedence (`GOOGLE_API_KEY` → `GEMINI_API_KEY`), invalid input (`400`), timeout (`504`), rate limit (`429`), and empty reply (`502`).
  - `test_aadhaar.py` (6 tests): normalization/masking/13-digit rejection, matching demo PDF + ticket-bound single-use token + masked-only storage, mismatch (`422`), invalid/masked input (`400`), unreadable blank PDF (`422`), ambiguous two-number PDF (`422`), alternative ID mode + unverified Aadhaar block (`403`) + duplicate block (`409`), invalid extension (`400`), and image OCR flow.
- **Live synthetic OCR test (`member5/test_documents/`, fictional number `4729 8153 6042`, marked `DEMO — NOT A REAL ID`):**
  - Digital PDF matching (`demo_ocr_sample.pdf` + `4729 8153 6042`): `HTTP 200`, `verified`, `masked_number: "XXXX-XXXX-6042"`.
  - Digital PDF mismatch (`demo_ocr_sample.pdf` + `1111 2222 3333`): `HTTP 422`, `NUMBER_MISMATCH`.
  - PNG image OCR (`demo_ocr_sample.png`): `HTTP 503`, `OCR_ENGINE_MISSING` on this machine because `tesseract.exe` binary is not yet installed.
- **Live Gemini FestBot test:** `HTTP 200`, `grounded: true` — accurately reported `EV11` as `FULL (0 seats left)` and `EV01` as `3` booked / `57` available out of `60`.

---

## 12. Security and Privacy Measures

- **API keys:** Read from `.env` at runtime, never hardcoded, printed, or returned in JSON responses; `.env` is excluded via `.gitignore`.
- **FestBot zero-PII grounding:** `get_public_events()` strips all names, emails, `user_id`, `registration_id`, `team_name`, and `team_member_ids` before building Gemini's system instruction.
- **Local OCR processing:** Uploaded documents never leave the local machine and are never sent to Gemini or external APIs.
- **No permanent storage of documents or full Aadhaar digits:** Uploads are processed inside `tempfile.TemporaryDirectory()` (deleted immediately upon return). Only `masked_reference` (`XXXX-XXXX-1234`) is stored in SQLite or returned in responses.
- **Upload validation:** Enforces `.jpg`, `.jpeg`, `.png`, `.pdf` extensions, `5 MB` cap (`MAX_CONTENT_LENGTH`), `%PDF-` header check, and Pillow image verification.
- **Constant-time comparison & anti-ambiguity:** Uses `hmac.compare_digest()` on all 12 digits; rejects `0` or `>1` distinct 12-digit matches without guessing missing digits.
- **Safe frontend rendering:** Uses `textContent` (not `innerHTML`) for user/API strings to prevent XSS.
- **Signed session tokens:** HttpOnly, SameSite=Lax cookies with single-use tokens bound to one exact `registration_id` (10-minute expiry).

---

## 13. Integration Requirements & Limitations

- **Shared database pending:** Currently uses local `member5/festflow_checkin.db`. To integrate with the team's shared database, replace or adapt `CheckInDatabase` in `member5/database.py` while keeping its public method signatures (`setup`, `get_registration`, `get_users_by_ids`, `get_organisers`, `get_attendance_record`, `insert_attendance`, `list_registrations_with_status`, `list_events_with_attendance`, `list_recent_check_ins`).
- **Cancellation status column pending:** `data/registrations.csv` does not yet include a `status` column; SQLite defaults seeded rows to `'active'`. Once the shared DB provides `status`, map it directly.
- **Authentication / RBAC pending:** Organiser check-in currently selects staff ID from `users.csv` without login sessions; integrate with the team's auth middleware once finalized.
- **Tesseract binary not installed on this PC:** Digital PDF matching works immediately; install `UB-Mannheim.TesseractOCR` via `winget` for JPG/PNG and scanned PDF OCR.
- **Document number matching only:** Does not verify cryptographic signatures, QR codes, or UIDAI identity records. Use synthetic `DEMO — NOT A REAL ID` documents for demos.
- **Session key persistence:** If `FLASK_SECRET_KEY` is not set in `.env`, a random key is generated per server start, which invalidates active verification tokens on restart (attendance records remain safe in SQLite).
