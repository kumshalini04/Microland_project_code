# Event Catalogue checks

## Check the event API

Use a fresh local PostgreSQL database with the supplied seed data. Follow the root README to start the Node backend. In a second terminal, run this from the repository root.

```sh
cd backend
node --test tests/catalogue.test.js
```

The suite makes one read-only request to `http://127.0.0.1:8000/api/events`. Set `CATALOGUE_URL` to the full endpoint if the local server runs elsewhere. It compares the response with the seed CSVs. New bookings and cancellations will change the expected counts, so run this check before the demo. Keep any shared database intact.

## Check the participant screen after integration

Choose a participant and open `/events`. These are manual checks for the React screen. The API tests alone cannot verify the UI.

| Action | Expected result with the original data |
| --- | --- |
| Clear all filters | 15 events in date and start-time order |
| Search for `cloud` | EV11, Cloud 101 Workshop, is visible with 0 of 5 seats left |
| Keep the search and enable available seats only | No matching events |
| Clear filters, choose 13 February and Technical | EV04 has 49 seats left and EV05 has 40 |
| Clear filters and enable available seats only | 14 events, with EV11 excluded |
| Open CodeSprint | EV01 has 59 of 60 seats left because its three-person team uses one ticket |

Use the API's `seats_left` on each card. Pass the event's `id` to the detail route, for example `/events/EV11`. After cancelling a ticket in a local demo, return to the catalogue and verify that the count increases by one.
