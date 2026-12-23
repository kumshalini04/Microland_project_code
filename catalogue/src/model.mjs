// Team events use one slot per active ticket unless the shared API supplies its own count.
export function catalogueRows(payload, unit = 'tickets') {
  const {events, registrations} = Array.isArray(payload) ? {events: payload} : payload;
  if (!Array.isArray(events)) throw new Error('Expected an events array.');
  const occupied = new Map();
  for (const row of registrations ?? []) {
    const status = String(row.status ?? '').toLowerCase().trim();
    if (['cancelled', 'canceled', 'rejected', 'waitlisted'].includes(status)) continue;
    const id = row.event_id ?? row.eventId;
    let size = 1;
    if (unit === 'people') {
      const members = String(row.team_member_ids ?? '').split(';');
      const unique = new Set([row.user_id, ...members].map(id => id?.trim()).filter(Boolean));
      size = Number(row.party_size ?? (unique.size || 1));
    }
    occupied.set(id, (occupied.get(id) ?? 0) + size);
  }

  return events.map(event => {
    const id = event.event_id ?? event.eventId ?? event.id;
    const name = event.event_name ?? event.eventName ?? event.name;
    const capacity = Number(event.capacity);
    if (!id || !name || !event.date || !Number.isInteger(capacity) || capacity < 0) {
      throw new Error('Each event needs an ID, name, date and valid capacity.');
    }
    const used = event.occupied_seats ?? event.occupiedSeats ??
      (Array.isArray(registrations) ? occupied.get(id) ?? 0 : null);
    const left = event.available_seats ?? event.availableSeats ?? event.seats_left ??
      (used == null ? null : capacity - Number(used));
    const seats = left == null || left === '' ? null : Number(left);
    const mismatch = seats != null && (!Number.isInteger(seats) || seats < 0 || seats > capacity);
    return {
      id, name, day: event.date, category: event.category || 'Other',
      start: event.start_time ?? event.startTime, end: event.end_time ?? event.endTime,
      venue: event.venue, fee: event.fee_inr ?? event.feeInr ?? event.fee,
      min: event.team_size_min ?? event.teamSizeMin, max: event.team_size_max ?? event.teamSizeMax,
      capacity, left: mismatch ? null : seats, mismatch
    };
  }).sort((a, b) => (a.day + a.start).localeCompare(b.day + b.start));
}

export function filterEvents(events, {query = '', day = '', category = '', available = false}) {
  const term = query.trim().toLowerCase();
  return events.filter(event =>
    event.name.toLowerCase().includes(term) &&
    (!day || event.day === day) &&
    (!category || event.category === category) &&
    (!available || event.left > 0));
}
