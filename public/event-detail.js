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

function renderMembers() {
  const currentUserId = currentUserSelect.value;
  memberList.innerHTML = participants.map((participant) => `
    <label>
      <input type="checkbox" name="member" value="${participant.user_id}" ${participant.user_id === currentUserId ? 'checked' : ''} />
      ${participant.name}
    </label>`).join('');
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

async function load() {
  const [eventResponse, usersResponse] = await Promise.all([
    fetch(`/api/events/${eventId}`),
    fetch('/api/users?role=Participant')
  ]);
  if (!eventResponse.ok) throw new Error('Event not found.');
  event = (await eventResponse.json()).event;
  participants = (await usersResponse.json()).users;
  currentUserSelect.innerHTML = participants.map((participant) =>
    `<option value="${participant.user_id}">${participant.name}</option>`
  ).join('');
  const savedUser = localStorage.getItem('festflow.currentUserId');
  if (participants.some((participant) => participant.user_id === savedUser)) currentUserSelect.value = savedUser;
  renderEvent();
  renderMembers();
}

currentUserSelect.addEventListener('change', () => {
  localStorage.setItem('festflow.currentUserId', currentUserSelect.value);
  renderMembers();
});

form.addEventListener('submit', async (submitEvent) => {
  submitEvent.preventDefault();
  const memberIds = selectedMemberIds();
  const currentUserId = currentUserSelect.value;
  if (!memberIds.includes(currentUserId)) {
    showMessage('Include yourself in the team before registering.', 'error');
    return;
  }
  registerButton.disabled = true;
  showMessage('Checking registration…');
  try {
    const response = await fetch(`/api/events/${eventId}/registrations`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-user-id': currentUserId },
      body: JSON.stringify({ teamName: document.querySelector('#team-name').value, memberIds })
    });
    const result = await response.json();
    if (!response.ok) throw new Error(result.message);
    showMessage(`Registration confirmed. Your ticket ID is ${result.ticketId}. ${result.seatsRemaining} seats remain.`, 'success');
    event.seats_remaining = result.seatsRemaining;
    renderEvent();
  } catch (error) {
    showMessage(error.message || 'Registration could not be completed.', 'error');
  } finally {
    if (event.seats_remaining > 0) registerButton.disabled = false;
  }
});

load().catch((error) => showMessage(error.message, 'error'));
