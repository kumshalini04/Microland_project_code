import { useEffect, useState } from 'react';
import { catalogueRows, filterEvents } from './model.js';
import './catalogue.css';

const initialFilters = { query: '', day: '', category: '', available: false };
const formatDay = (day) => new Date(`${day}T12:00:00`).toLocaleDateString('en-IN', {
  weekday: 'short', day: 'numeric', month: 'short'
});

export default function EventCatalogue({ onDetails }) {
  const [rows, setRows] = useState([]);
  const [filters, setFilters] = useState(initialFilters);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [version, setVersion] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    async function load() {
      setLoading(true);
      setError('');
      try {
        const response = await fetch('/api/events', { signal: controller.signal, cache: 'no-store' });
        if (!response.ok) throw new Error();
        const payload = await response.json();
        if (!controller.signal.aborted) setRows(catalogueRows(payload));
      } catch {
        if (!controller.signal.aborted) setError('Events could not be loaded. Check the backend and retry.');
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    }
    load();
    return () => controller.abort();
  }, [version]);

  const days = [...new Set(rows.map((event) => event.day))].sort();
  const categories = [...new Set(rows.map((event) => event.category))].sort();
  const matches = filterEvents(rows, filters);
  const change = (patch) => setFilters((current) => ({ ...current, ...patch }));

  return <section className="catalogue" aria-label="Event catalogue">
    <header className="catalogue-banner">
      <span className="brand">✦ FestFlow</span>
      <h1>Explore events</h1>
      <p>Find your next fest experience. Live availability is shown for every event.</p>
    </header>
    <div className="catalogue-controls">
      <input type="search" placeholder="Search events by name" aria-label="Search events"
        value={filters.query} onChange={(event) => change({ query: event.target.value })} />
      <select aria-label="Day" value={filters.day} onChange={(event) => change({ day: event.target.value })}>
        <option value="">All days</option>
        {days.map((day) => <option key={day} value={day}>{formatDay(day)}</option>)}
      </select>
      <select aria-label="Category" value={filters.category} onChange={(event) => change({ category: event.target.value })}>
        <option value="">All categories</option>
        {categories.map((category) => <option key={category} value={category}>{category}</option>)}
      </select>
      <label className="availability-filter"><input type="checkbox" checked={filters.available}
        onChange={(event) => change({ available: event.target.checked })} /> Seats available</label>
      <button className="text-button" onClick={() => setFilters(initialFilters)}>Clear filters</button>
    </div>
    <div className="catalogue-results"><strong>{loading ? 'Updating events…' : `${matches.length} of ${rows.length} events`}</strong>
      <button className="text-button" onClick={() => setVersion((current) => current + 1)}>Refresh</button></div>
    {error && <div className="notice error">{error}</div>}
    {!error && !loading && matches.length === 0 && <div className="notice">No events match these filters.</div>}
    <div className="event-grid">{matches.map((event) => <article className="event-card" key={event.id}>
      <div className="event-meta"><span>{event.category}</span><b>{event.fee ? `₹${event.fee}` : 'Free'}</b></div>
      <h2>{event.name}</h2>
      <p>◷ {formatDay(event.day)} · {event.start}–{event.end}</p>
      <p>⌖ {event.venue}</p>
      <p>♟ {event.max === 1 ? 'Solo' : `Team of ${event.min}${event.min === event.max ? '' : `–${event.max}`}`}</p>
      <footer><strong className={event.left === 0 ? 'full' : 'open'}>{event.left === 0 ? 'Full · 0 seats left' : `${event.left} of ${event.capacity} seats left`}</strong>
        <button className="text-button" onClick={() => onDetails(event.id)}>View details →</button></footer>
    </article>)}</div>
  </section>;
}
