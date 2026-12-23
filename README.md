# FestFlow – Campus Fest Event Manager

## Registration module

The event-detail page is available at `/events/:eventId`, for example
`/events/EV01`. It loads the CSV data into SQLite on the first server start.

```bash
npm install
npm start
```

The registration endpoint is `POST /api/events/:eventId/registrations`. It
enforces participant-only access, capacity, duplicate registration, valid team
size and members, and time-clash checks for every team member. Select the
participant in the page before registering; the selected ID is sent in the
`x-user-id` header until the login module is integrated.

## Team ownership

| Member | Module |
| --- | --- |
| To be assigned | Event Detail & Register — capacity, clash and team-size rules |
