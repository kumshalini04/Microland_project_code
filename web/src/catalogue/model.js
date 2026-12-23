// Adapted from the supplied Event Catalogue module. The API's live seat count wins.
export function catalogueRows(payload) {
  const { events } = Array.isArray(payload) ? { events: payload } : payload;
  if (!Array.isArray(events)) throw new Error('Expected an events array.');
  return events.map((event) => {
    const id = event.event_id ?? event.eventId ?? event.id;
    const name = event.event_name ?? event.eventName ?? event.name;
    const capacity = Number(event.capacity);
    if (!id || !name || !event.date || !Number.isInteger(capacity) || capacity < 0) {
      throw new Error('Each event needs an ID, name, date and valid capacity.');
    }
    const seats = event.availableSeats ?? event.available_seats ?? event.seats_remaining ?? null;
    return {
      id,
      name,
      day: event.date,
      category: event.category || 'Other',
      start: event.start_time ?? event.startTime,
      end: event.end_time ?? event.endTime,
      venue: event.venue,
      fee: event.fee_inr ?? event.feeInr ?? event.fee,
      min: Number(event.team_size_min ?? event.teamSizeMin ?? 1),
      max: Number(event.team_size_max ?? event.teamSizeMax ?? 1),
      capacity,
      left: seats == null ? null : Number(seats)
    };
  }).sort((a, b) => (a.day + a.start).localeCompare(b.day + b.start));
}

export function filterEvents(events, { query = '', day = '', category = '', available = false }) {
  const term = query.trim().toLowerCase();
  return events.filter((event) =>
    event.name.toLowerCase().includes(term) &&
    (!day || event.day === day) &&
    (!category || event.category === category) &&
    (!available || event.left > 0)
  );
}
