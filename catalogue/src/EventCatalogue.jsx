import React, {useEffect, useState} from 'react';
import {catalogueRows, filterEvents} from './model.mjs';
import './catalogue.css';

const initial = {query: '', day: '', category: '', available: false};
const formatDay = day => new Date(day + 'T12:00:00').toLocaleDateString('en-IN',
  {weekday: 'short', day: 'numeric', month: 'short'});

async function getEvents(signal) {
  const response = await fetch('/api/events', {signal, cache: 'no-store'});
  if (!response.ok) throw new Error('Could not load events (' + response.status + ')');
  return response.json();
}

function Icon({name}) {
  const icons = {
    search: <><circle cx="10" cy="10" r="6.8"/><path d="m15 15 6 6"/></>,
    time: <><circle cx="12" cy="12" r="9"/><path d="M12 6v6l4 2"/></>,
    venue: <><path d="M20 10q0 5-8 12-8-7-8-12a8 8 0 1 1 16 0Z"/><circle cx="12" cy="10" r="2.5"/></>,
    team: <><circle cx="9" cy="8" r="3"/><path d="M2 20a7 6 0 0 1 14 0M16 5q6 3 0 6m1 3q5 1 5 6"/></>,
    arrow: <path d="M3 12h17m-7-7 7 7-7 7"/>,
    refresh: <path d="M20 4v6h-6m6 0a8.5 8.5 0 1 0 0 5"/>
  };
  return <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor"
    strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{icons[name]}</svg>;
}

function Star() {
  return <svg aria-hidden="true" viewBox="0 0 100 100" width="100%" height="100%">
    {[0,45,90,135].map(angle => <rect key={angle} x="44" y="0" width="12" height="100"
      transform={'rotate(' + angle + ' 50 50)'} rx="3" fill="currentColor"/>)}
  </svg>;
}

function EventCard({event: e, onDetails}) {
  const team = !e.max ? '' : Number(e.max) === 1 ? 'Solo' :
    'Team of ' + (Number(e.min) === Number(e.max) ? e.max : e.min + '–' + e.max);
  const price = e.fee == null ? '' : Number(e.fee) === 0 ? 'Free' : '₹' + e.fee;
  const seats = e.mismatch ? 'Check capacity' : e.left == null ? 'Availability unknown' :
    e.left === 0 ? 'Full · 0 of ' + e.capacity + ' left' : e.left + ' of ' + e.capacity + ' left';
  return <article className="ff-card" data-id={e.id}>
    <div className="ff-meta">
      <span data-category={e.category}>{e.category}</span>
      <b>{price}</b>
    </div>
    <h3>{e.name}</h3>
    <div className="ff-info"><Icon name="time"/>{formatDay(e.day)}
      {e.start && ' · ' + e.start}{e.end && ' – ' + e.end}</div>
    {e.venue && <div className="ff-info"><Icon name="venue"/>{e.venue}</div>}
    {team && <div className="ff-info"><Icon name="team"/>{team}</div>}
    <footer>
      <span className={e.left > 0 ? 'ff-open' : e.left === 0 ? 'ff-full' : 'ff-unknown'}>{seats}</span>
      {onDetails ? <button onClick={() => onDetails(e.id)} aria-label={'View details for ' + e.name}>
        View details <Icon name="arrow"/></button> :
        <a href={'/events/' + encodeURIComponent(e.id)}>View details <Icon name="arrow"/></a>}
    </footer>
  </article>;
}

export default function EventCatalogue({loadEvents = getEvents, onDetails, capacityUnit = 'tickets'}) {
  const [rows, setRows] = useState([]);
  const [filters, setFilters] = useState(initial);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [version, setVersion] = useState(0);
  const reload = () => setVersion(i => i + 1);

  useEffect(() => {
    const controller = new AbortController();
    const {signal} = controller;
    async function refresh() {
      setLoading(true);
      setError('');
      try {
        const payload = await loadEvents(signal);
        if (!signal.aborted) setRows(catalogueRows(payload, capacityUnit));
      } catch {
        if (!signal.aborted) setError('Events could not be loaded. Check your connection and retry.');
      } finally {
        if (!signal.aborted) setLoading(false);
      }
    }
    refresh();
    return () => controller.abort();
  }, [loadEvents, capacityUnit, version]);

  useEffect(() => {
    const triggers = ['focus', 'pageshow', 'festflow:changed'];
    triggers.forEach(event => window.addEventListener(event, reload));
    return () => triggers.forEach(event => window.removeEventListener(event, reload));
  }, []);

  const days = [...new Set(rows.map(e => e.day))].sort();
  const categories = [...new Set(rows.map(e => e.category))].sort();
  const matches = filterEvents(rows, filters);
  const change = patch => setFilters(old => ({...old, ...patch}));
  return <section className="ff" aria-label="Event catalogue">
    <header className="ff-banner">
      <div className="ff-brand"><span aria-hidden="true"><Star/></span> FestFlow</div>
      <h1>Explore events</h1>
      <p>{days.length ? days.length + (days.length === 1 ? ' day' : ' days') + '  /  ' +
        categories.length + (categories.length === 1 ? ' category' : ' categories') : 'Campus fest'}</p>
      <div className="ff-art" aria-hidden="true"><i/><b><Star/></b></div>
    </header>
    <div className="ff-controls">
      <label className="ff-search"><Icon name="search"/>
        <input type="search" aria-label="Search events" placeholder="Search events by name"
          value={filters.query} onChange={e => change({query: e.target.value})}/></label>
      <select aria-label="Day" value={filters.day} onChange={e => change({day:e.target.value})}>
        <option value="">All days</option>
        {days.map(day => <option key={day} value={day}>{formatDay(day)}</option>)}
      </select>
      <select aria-label="Category" value={filters.category} onChange={e => change({category:e.target.value})}>
        <option value="">All categories</option>
        {categories.map(c => <option key={c}>{c}</option>)}
      </select>
      <label className="ff-check"><input type="checkbox" checked={filters.available}
        onChange={e => change({available:e.target.checked})}/>Seats available</label>
      <button onClick={() => setFilters(initial)}>Clear filters</button>
    </div>
    <div className="ff-results">
      <strong role="status">{error ? 'Unable to refresh' : loading ? 'Updating events…' :
        matches.length + ' of ' + rows.length + ' events'}</strong>
      <button onClick={reload} disabled={loading}><Icon name="refresh"/>Refresh</button>
    </div>
    {error ? <div role="alert" className="ff-message">{error} <button onClick={reload}>Retry</button></div> :
      !matches.length && !loading ? <div className="ff-message">{rows.length ?
        'No events match these filters.' : 'No events have been published yet.'}</div> :
      <div className="ff-grid">{matches.map(event =>
        <EventCard key={event.id} event={event} onDetails={onDetails}/>)}</div>}
  </section>;
}
