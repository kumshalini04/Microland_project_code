# FestFlow (Team 2)

| Member | Module | Frontend (src/pages) | Backend (src/routes) |
|---|---|---|---|
| 1 shalini | Login/roles + My Registrations | m1-auth | auth.js |
| 2 Akhil | Event Catalogue | m2-catalogue | events.js | testing
| 3 jayprakash kumar | Event Detail & Register | m3-register | registrations.js |
| 4 Anshikha | Organiser Dashboard + AI writer | m4-organiser | organiser.js |
| 5 nithesh| Check-in Desk + FestBot | m5-checkin | checkin.js |

## Run locally
Seed data is in backend/data/ and loads on first start.
Capacity counts registrations: a team takes 1 seat.

    cd backend
    npm install
    cp .env.example .env      # set DATABASE_URL
    npm run dev

    cd frontend
    npm install
    npm run dev

## Deploy on Render
New > Blueprint > pick this repo. Then set FRONTEND_URL (API) and VITE_API_URL (web)
to each other's URLs, without a trailing slash, and redeploy both.
