# FestFlow · Member 2 · Event Catalogue

Akhil Royal · akhilroyal162 · akhil_hackathon

## Try the catalogue

Use Node.js 22.12+ or a recent Node.js 20 release (20.19+). From the repository root:

    cd catalogue
    npm ci
    npm test
    npm run dev

Open the local URL printed by Vite. The preview reads the 15 supplied events and a reduced version of the 9 tickets with participant names and IDs omitted. It has a read-only details dialog. No database or keys are required for the preview. Use npm run build to check the preview build.

## Connect the team app

Import the component from catalogue/src/EventCatalogue.jsx into the participant route. It only needs React and its two sibling files. If your team app is in a separate Vite root, put these three files together inside its src directory. The preview is separate from the component.

    import EventCatalogue from './catalogue/src/EventCatalogue.jsx';

    // Inside the participant route, with navigate from your router
    <EventCatalogue onDetails={id => navigate('/events/' + encodeURIComponent(id))} />

By default the component uses GET /api/events. The preview URL with ?live appended also uses that endpoint through a development proxy to http://localhost:3000. Set FESTFLOW_BACKEND to change the proxy target before starting Vite.

The preferred response is an array of events with the fields from events.csv and available_seats or availableSeats. Include current counts from the registration service. The component can also accept an object containing events and registrations arrays. Pass a stable loadEvents(signal) function returning that data if your API URL or storage differs. Keep authorization and final capacity checks on the server. Missing counts display as unknown and are excluded from available-only results.

Each active team ticket takes one slot by default. Confirm this convention with the registration owner. To count individuals instead, set capacityUnit="people" when using raw registrations. EV01 then has 57 places left instead of 59. Explicit server counts always win. The list reloads on mount, window focus, pageshow, manual refresh and this same-window event after an update:

    window.dispatchEvent(new Event('festflow:changed'))

## Quick demo

1. Search for CLOUD. EV11 has 0 of 5 places left. Open details.
2. Turn on Seats available. The full workshop disappears. Clear filters.
3. Choose 13 February and Technical. EV04 and EV05 appear.
4. In the integrated app, use another module to cancel a registration or create an event, then return to the catalogue and verify the result.

## Walkthrough

The effect loads data. catalogueRows counts active tickets by event ID using a Map. filterEvents applies all selected conditions together without changing the original array. React maps the results to cards. A refresh cancels the previous fetch so that late responses cannot replace newer results. With R registrations and E events, counting takes O(R + E), sorting takes O(E log E), and each filter change scans the event names once.
