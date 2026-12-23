# FestFlow – Campus Fest Event Manager (Team 2)

## Team Modules

| Member | Module | Frontend (src/pages) | Backend (src/routes) |
|---|---|---|---|
| 1 Shalini | Login/Roles + My Registrations | m1-auth | auth.js |
| 2 Akhil | Event Catalogue | m2-catalogue | events.js |
| 3 Jayprakash Kumar | Event Detail & Register | m3-register | registrations.js |
| 4 Anshikha | Organiser Dashboard + AI Writer | m4-organiser | organiser.js |
| 5 Nithesh | Check-in Desk + FestBot | m5-checkin | checkin.js |

## Registration Module

The event-detail page is available at `/events/:eventId`,
for example `/events/EV01`.

It loads the CSV data into SQLite on the first server start.

The registration endpoint is:

`POST /api/events/:eventId/registrations`

It enforces:
- Participant-only access
- Event capacity
- Duplicate registration prevention
- Valid team size and members
- Time-clash checks for every team member

Select the participant in the page before registering.
The selected ID is sent in the `x-user-id` header
until the login module is integrated.

## Run Locally

### Registration module

```bash
npm install
npm start