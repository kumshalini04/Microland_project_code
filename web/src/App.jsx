import { useEffect, useState } from 'react';
import EventCatalogue from './catalogue/EventCatalogue.jsx';
import './app.css';

function route() {
  return window.location.hash.slice(1) || '/login';
}

function navigate(path) {
  window.location.hash = path;
}

function LoginPage({ onLogin }) {
  const [users, setUsers] = useState([]);
  const [userId, setUserId] = useState(localStorage.getItem('festflow.currentUserId') || '');
  const [error, setError] = useState('');
  useEffect(() => { fetch('/api/users').then((response) => response.json()).then(({ users }) => {
    setUsers(users);
    if (!userId && users[0]) setUserId(users.find((user) => user.role === 'Participant')?.user_id || users[0].user_id);
  }).catch(() => setError('Could not load users. Start the backend server and retry.')); }, []);
  const selected = users.find((user) => user.user_id === userId);
  return <main className="login-page"><section className="login-card"><span className="brand">✦ FestFlow</span><h1>Welcome to the campus fest</h1><p>Choose your demo profile to explore the events and manage registrations.</p>
    {import.meta.env.VITE_PUBLIC_DEMO === 'true' && <p>This public demo resets when the server restarts. Use fictional team names.</p>}
    <label>Your profile<select value={userId} onChange={(event) => setUserId(event.target.value)}>{users.map((user) => <option key={user.user_id} value={user.user_id}>{user.name} — {user.role}</option>)}</select></label>
    {selected && <p className="role-chip">Selected role: {selected.role}</p>}{error && <p className="inline-error">{error}</p>}
    <button className="primary" disabled={!selected} onClick={() => onLogin(selected)}>Continue to events</button>
  </section></main>;
}

function EventDetails({ eventId, currentUser, onRegistered }) {
  const [event, setEvent] = useState();
  const [booking, setBooking] = useState({});
  const [participants, setParticipants] = useState([]);
  const [memberIds, setMemberIds] = useState(currentUser ? [currentUser.user_id] : []);
  const [teamName, setTeamName] = useState('');
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    const controller = new AbortController();
    const options = { signal: controller.signal, headers: { 'x-user-id': currentUser.user_id } };
    Promise.all([
      fetch(`/api/events/${eventId}`, options).then(r => r.json()),
      fetch('/api/users?role=Participant', options).then(r => r.json())
    ]).then(([data, profiles]) => {
      if (!data.event || !profiles.users) return setMessage(data.message || 'Event unavailable.');
      setBooking(data);
      setParticipants(profiles.users);
      setEvent(data.event);
    }).catch(error => {
      if (error.name !== 'AbortError') setMessage('Could not load this event.');
    });
    return () => controller.abort();
  }, [eventId, currentUser.user_id]);
  if (!event) return <main className="screen"><button className="back" onClick={() => navigate('/catalogue')}>Back to catalogue</button><p>{message || 'Loading event…'}</p></main>;
  const toggleMember = (id) => setMemberIds((members) => members.includes(id) ? members.filter((member) => member !== id) : [...members, id]);
  const submit = async (formEvent) => { formEvent.preventDefault(); setBusy(true); setMessage(''); try { const response = await fetch(`/api/events/${eventId}/registrations`, { method: 'POST', headers: { 'Content-Type': 'application/json', 'x-user-id': currentUser.user_id }, body: JSON.stringify({ teamName, memberIds }) }); const result = await response.json(); if (!response.ok) throw new Error(result.message); onRegistered(result); } catch (error) { setMessage(error.message || 'Registration could not be completed.'); } finally { setBusy(false); } };
  const { ticket, unavailable = {} } = booking;
  const conflict = unavailable[currentUser.user_id];
  const teamEvent = event.team_size_max > 1;
  return <main className="screen"><button className="back" onClick={() => navigate('/catalogue')}>← Back to catalogue</button><div className="detail-layout"><article className="detail-card"><span className="category">{event.category}</span><h1>{event.event_name}</h1><p className="lead">{event.description || 'Join this FestFlow event and secure your place before capacity fills.'}</p><dl><div><dt>Date & time</dt><dd>{event.date} · {event.start_time}–{event.end_time}</dd></div><div><dt>Venue</dt><dd>{event.venue}</dd></div><div><dt>Fee</dt><dd>{event.fee_inr ? `₹${event.fee_inr}` : 'Free'}</dd></div><div><dt>Seats</dt><dd>{event.seats_remaining} of {event.capacity} left</dd></div></dl></article>
    {currentUser.role !== 'Participant' ? <p>Choose a participant profile to register.</p> :
      ticket || conflict ? <section className="register-card" role="status">
        <h2>{ticket ? 'You’re already registered' : 'Time conflict'}</h2>
        <p>{currentUser.name} · {currentUser.user_id}</p>
        {ticket ? <p>Ticket <strong>{ticket.ticketId}</strong>{ticket.teamName && <> · Team {ticket.teamName}</>}</p> : <p>{conflict}</p>}
        <button className="primary" onClick={() => navigate('/catalogue')}>Explore other events</button>
        <button className="text-button" onClick={() => navigate('/login')}>Switch profile</button>
      </section> :
      <form className="register-card" onSubmit={submit}><h2>Register</h2><p>Registering as <strong>{currentUser.name}</strong></p><p className="hint">{teamEvent ? `Select ${event.team_size_min}–${event.team_size_max} participants, including yourself.` : 'This is an individual event.'}</p>{teamEvent && <label>Team name <input value={teamName} onChange={(event) => setTeamName(event.target.value)} placeholder="Optional team name" /></label>}<fieldset><legend>{teamEvent ? 'Team members' : 'Participant'}</legend>{participants.filter(p => teamEvent || p.user_id === currentUser.user_id).map((participant) => <label className="member" key={participant.user_id}><input type="checkbox" disabled={busy || participant.user_id === currentUser.user_id || !!unavailable[participant.user_id]} checked={memberIds.includes(participant.user_id)} onChange={() => toggleMember(participant.user_id)} />{participant.name} ({participant.user_id}){unavailable[participant.user_id] && ' — ' + unavailable[participant.user_id]}</label>)}</fieldset>{message && <p className="inline-error">{message}</p>}<button className="primary" disabled={busy || event.seats_remaining === 0}>{event.seats_remaining === 0 ? 'Event is full' : busy ? 'Checking…' : 'Confirm registration'}</button></form>}</div></main>;
}

function Confirmation({ registration }) {
  return <main className="confirmation"><section><span className="success-mark">✓</span><h1>You’re registered!</h1><p>Your ticket ID is <strong>{registration?.ticketId || 'not available'}</strong>.</p>{registration && <p>{registration.seatsRemaining} seats remain for this event.</p>}<button className="primary" onClick={() => navigate('/catalogue')}>Explore more events</button></section></main>;
}

export default function App() {
  const [currentRoute, setCurrentRoute] = useState(route());
  const [currentUser, setCurrentUser] = useState(() => JSON.parse(localStorage.getItem('festflow.currentUser') || 'null'));
  const [registration, setRegistration] = useState(() => JSON.parse(sessionStorage.getItem('festflow.lastRegistration') || 'null'));
  useEffect(() => { const update = () => setCurrentRoute(route()); window.addEventListener('hashchange', update); return () => window.removeEventListener('hashchange', update); }, []);
  const login = (user) => { localStorage.setItem('festflow.currentUser', JSON.stringify(user)); localStorage.setItem('festflow.currentUserId', user.user_id); setCurrentUser(user); navigate('/catalogue'); };
  const registered = (result) => { sessionStorage.setItem('festflow.lastRegistration', JSON.stringify(result)); setRegistration(result); window.dispatchEvent(new Event('festflow:changed')); navigate('/confirmation'); };
  if (!currentUser || currentRoute === '/login') return <LoginPage onLogin={login} />;
  if (currentRoute === '/catalogue') return <><nav><span className="brand">✦ FestFlow</span><span>{currentUser.name}</span><button className="text-button" onClick={() => { localStorage.removeItem('festflow.currentUser'); setCurrentUser(null); navigate('/login'); }}>Switch user</button></nav><EventCatalogue onDetails={(id) => navigate(`/events/${id}`)} /></>;
  if (currentRoute.startsWith('/events/')) return <EventDetails key={currentRoute} eventId={currentRoute.split('/').pop()} currentUser={currentUser} onRegistered={registered} />;
  if (currentRoute === '/confirmation') return <Confirmation registration={registration} />;
  navigate('/catalogue'); return null;
}
