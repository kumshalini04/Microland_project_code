// Run against a freshly seeded local API. This suite only reads GET /api/events.
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { before, test } from 'node:test'
import { parse } from 'csv-parse/sync'

function seed(file) {
  return parse(readFileSync(new URL('../data/' + file, import.meta.url)), {
    columns: true, bom: true, trim: true, skip_empty_lines: true,
  })
}

const events = seed('events.csv')
const tickets = seed('registrations.csv')
let catalogue

before(async () => {
  const url = process.env.CATALOGUE_URL || 'http://127.0.0.1:8000/api/events'
  const response = await fetch(url, { signal: AbortSignal.timeout(5000) })
  assert.equal(response.status, 200)
  catalogue = await response.json()
  assert.ok(Array.isArray(catalogue))
})

test('the catalogue contains every seed event exactly once in date and time order', () => {
  const ids = catalogue.map(event => event.id)
  assert.deepEqual([...ids].sort(), events.map(event => event.event_id).sort())
  const starts = catalogue.map(event => event.date + ' ' + event.start_time)
  assert.deepEqual(starts, [...starts].sort())
})

test('names, dates and categories match the fields used by search and filters', () => {
  for (const event of events) {
    const row = catalogue.find(item => item.id === event.event_id)
    assert.ok(row, 'Missing ' + event.event_id)
    assert.equal(row.name, event.event_name, row.id)
    assert.equal(row.date, event.date, row.id)
    assert.equal(row.category, event.category, row.id)
    assert.equal(row.start_time.slice(0, 5), event.start_time, row.id)
  }
})

test('each ticket consumes one seat, including tickets with several team members', () => {
  for (const event of events) {
    const row = catalogue.find(item => item.id === event.event_id)
    const booked = tickets.filter(ticket => ticket.event_id === event.event_id).length
    assert.equal(row.capacity, Number(event.capacity), row.id)
    assert.equal(row.seats_left, Number(event.capacity) - booked, row.id)
  }
})

test('the full workshop remains visible and has zero seats left', () => {
  const workshop = catalogue.find(event => event.id === 'EV11')
  assert.ok(workshop, 'EV11 is missing from the catalogue')
  assert.equal(workshop.seats_left, 0)
})
