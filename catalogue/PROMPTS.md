## Akhil Royal · Member 2 · Event Catalogue

The following are summaries of the AI-assisted work in this chat. The original conversation records the requests.

- Use React and Vite to implement the Event Catalogue on akhil_hackathon, keeping other members’ modules separate.
- Use the supplied FestFlow data to show event cards, remaining capacity and combined search, day, category and availability filters.
- Test full events, cancellation, changes to the list and mobile layouts, then prepare the work for GitHub.

### Issue found during review

The first mobile layout squeezed both dropdowns to the word “All”. The AI assistant caught this in a 375-pixel browser screenshot and changed the layout so the dropdowns share a row, with the checkbox and Clear filters below. A second mobile screenshot showed both complete labels. The component was tested with the supplied CSV records and simulated API responses. The team backend still needs an integration test.
