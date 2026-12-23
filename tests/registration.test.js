const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { once } = require('node:events');
process.env.FESTFLOW_STORAGE = 'sqlite';
process.env.FESTFLOW_DB = ':memory:';
const app = require('../src');
const db = require('../src/db/connection');
let server, base;

before(async () => {
  server = app.listen(0, '127.0.0.1');
  await once(server, 'listening');
  base = 'http://127.0.0.1:' + server.address().port;
});
after(() => { server.close(); db.close(); });

async function request(path, status, options) {
  const response = await fetch(base + '/api/' + path, options);
  const body = await response.json();
  assert.equal(response.status, status, JSON.stringify(body));
  return body;
}
function register(event, user, body, status = 400) {
  return request('events/' + event + '/registrations', status, {
    method: 'POST', headers: { 'Content-Type': 'application/json', 'x-user-id': user },
    body: JSON.stringify(body)
  });
}

test('demo data, participant filter and missing event', async () => {
  assert.equal((await request('users?role=Participant', 200)).users.length, 18);
  assert.equal((await request('events', 200)).events.length, 15);
  assert.equal((await request('events/unknown', 404)).code, 'EVENT_NOT_FOUND');
  assert.equal((await fetch(base + '/events/EV01')).status, 200);
});

test('U12 sees the existing team ticket, a clash and an eligible event separately', async () => {
  const profile = { headers: { 'x-user-id': 'U12' } };
  const booked = await request('events/EV01', 200, profile);
  assert.deepEqual(booked.ticket, { ticketId: 'R008', teamName: 'Null Pointers' });
  const other = await request('events/EV01', 200, { headers: { 'x-user-id': 'U16' } });
  assert.equal(other.ticket, null);
  assert.equal(other.unavailable.U12, 'Already registered');
  assert.match((await request('events/EV02', 200, profile)).unavailable.U12, /Time conflict/);
  const eligible = await request('events/EV04', 200, profile);
  assert.equal(eligible.unavailable.U12, undefined);
  assert.equal(eligible.ticket, null);
  await register('EV04', 'U12', {}, 201);
});

test('registration requires a participant and valid input', async () => {
  await register('EV02', '', {}, 401);
  await register('EV02', 'U01', {}, 403);
  assert.equal((await register('EV02', 'U20', { teamName: 17 })).code, 'INVALID_PAYLOAD');
  assert.equal((await register('EV01', 'U20', {})).code, 'INVALID_TEAM_SIZE');
  assert.equal((await register('EV01', 'U20', {memberIds:['U20','U20']})).code, 'DUPLICATE_TEAM_MEMBER');
});

test('full events, duplicate tickets and clashes for a teammate are rejected', async () => {
  assert.equal((await register('EV11', 'U20', {})).code, 'EVENT_FULL');
  assert.equal((await register('EV02', 'U08', {})).code, 'ALREADY_REGISTERED');
  assert.equal((await register('EV01', 'U20', {memberIds:['U20','U08']})).code, 'TIME_CLASH');
});

test('one team takes one slot and every team member is registered', async () => {
  const ticket = await register('EV01', 'U20', {memberIds:['U20','U19']}, 201);
  assert.equal(ticket.seatsRemaining, 58);
  assert.equal((await request('events/EV01/availability', 200)).seatsTaken, 2);
  assert.equal((await register('EV01', 'U19', {memberIds:['U19','U18']})).code, 'ALREADY_REGISTERED');
});

test('solo registration commits and a repeat is rejected', async () => {
  await register('EV02', 'U16', {}, 201);
  assert.equal((await register('EV02', 'U16', {})).code, 'ALREADY_REGISTERED');
});
