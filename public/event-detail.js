const eventId = window.location.pathname.split('/').pop();
const currentUserSelect = document.querySelector('#current-user');
const memberList = document.querySelector('#member-list');
const form = document.querySelector('#registration-form');
const message = document.querySelector('#form-message');
const registerButton = document.querySelector('#register-button');
let event;
let participants = [];

function showMessage(text, type = '') {
  message.textContent = text;
  message.className = `message ${type}`;
}

function selectedMemberIds() {
  return [...document.querySelectorAll('input[name="member"]:checked')].map((input) => input.value);
}

function renderMembers(unavailable) {
  const currentUserId = currentUserSelect.value;
  memberList.replaceChildren();
  for (const person of participants) {
    const self = person.user_id === currentUserId;
    if (!self && event.team_size_max === 1) continue;
    const label = document.createElement('label');
    const input = document.createElement('input');
    const reason = unavailable[person.user_id];
    Object.assign(input, { type: 'checkbox', name: 'member', value: person.user_id,
      checked: self, disabled: self || !!reason });
    label.append(input, person.name + ' (' + person.user_id + ')' + (reason ? ' — ' + reason : ''));
    memberList.append(label);
  }
}

function renderEvent() {
  document.title = `FestFlow | ${event.event_name}`;
  document.querySelector('#category').textContent = event.category;
  document.querySelector('#event-name').textContent = event.event_name;
  document.querySelector('#when').textContent = `${event.date} · ${event.start_time}–${event.end_time}`;
  document.querySelector('#venue').textContent = event.venue;
  document.querySelector('#fee').textContent = event.fee_inr ? `₹${event.fee_inr}` : 'Free';
  document.querySelector('#availability').textContent = `${event.seats_remaining} of ${event.capacity} seats left`;
  document.querySelector('#size-help').textContent = event.team_size_min === event.team_size_max
    ? `This event requires exactly ${event.team_size_min} participant${event.team_size_min === 1 ? '' : 's'}.`
    : `This event needs ${event.team_size_min}–${event.team_size_max} participants.`;
  document.querySelector('#team-name-field').hidden = event.team_size_max === 1;
  registerButton.disabled = event.seats_remaining <= 0;
  if (event.seats_remaining <= 0) showMessage('This event is full. No seats are available.', 'error');
}

async function updateProfile() {
  const userId = currentUserSelect.value;
  registerButton.disabled = true;
  currentUserSelect.disabled = true;
  showMessage('Checking availability…');
  try {
    const response = await fetch(`/api/events/${eventId}`, { headers: { 'x-user-id': userId } });
    if (!response.ok) throw new Error('Event unavailable.');
    const data = await response.json();
    event = data.event;
    showMessage('');
    renderEvent();
    renderMembers(data.unavailable);
    if (data.ticket) {
      const { ticketId, teamName } = data.ticket;
      showMessage('Already registered. Ticket ' + ticketId + (teamName ? ' · Team ' + teamName : ''), 'success');
      registerButton.disabled = true;
    } else if (data.unavailable[userId]) {
      showMessage(data.unavailable[userId], 'error');
      registerButton.disabled = true;
    }
  } catch (error) {
    registerButton.disabled = true;
    showMessage(error.message, 'error');
  } finally {
    currentUserSelect.disabled = false;
  }
}

async function load() {
  registerButton.disabled = true;
  const usersResponse = await fetch('/api/users?role=Participant');
  participants = (await usersResponse.json()).users;
  currentUserSelect.replaceChildren(...participants.map(p => new Option(p.name + ' (' + p.user_id + ')', p.user_id)));
  const savedUser = localStorage.getItem('festflow.currentUserId');
  if (participants.some((participant) => participant.user_id === savedUser)) currentUserSelect.value = savedUser;
  await updateProfile();
}

currentUserSelect.addEventListener('change', () => {
  localStorage.setItem('festflow.currentUserId', currentUserSelect.value);
  updateProfile();
});

form.addEventListener('submit', async (submitEvent) => {
  submitEvent.preventDefault();
  if (registerButton.disabled) return;
  const memberIds = selectedMemberIds();
  const currentUserId = currentUserSelect.value;
  if (!memberIds.includes(currentUserId)) {
    showMessage('Include yourself in the team before registering.', 'error');
    return;
  }
  registerButton.disabled = true;
  currentUserSelect.disabled = true;
  showMessage('Checking registration…');
  try {
    const response = await fetch(`/api/events/${eventId}/registrations`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-user-id': currentUserId },
      body: JSON.stringify({ teamName: document.querySelector('#team-name').value, memberIds })
    });
    const result = await response.json();
    if (!response.ok) throw new Error(result.message);
    event.seats_remaining = result.seatsRemaining;
    renderEvent();
    registerButton.disabled = true;
    showMessage(`Registration confirmed. Your ticket ID is ${result.ticketId}.`, 'success');
  } catch (error) {
    registerButton.disabled = false;
    showMessage(error.message || 'Registration could not be completed.', 'error');
  } finally {
    currentUserSelect.disabled = false;
  }
});

load().catch((error) => showMessage(error.message, 'error'));
