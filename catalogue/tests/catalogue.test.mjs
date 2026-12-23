import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import Papa from 'papaparse';
import {catalogueRows, filterEvents} from '../src/model.mjs';

function csv(name) {
  const file = new URL('../preview/data/' + name + '.csv', import.meta.url);
  return Papa.parse(readFileSync(file, 'utf8'), {header:true, skipEmptyLines:true}).data;
}
const events = csv('events'), registrations = csv('registrations');
const rows = catalogueRows({events, registrations});
const seats = (list, id) => list.find(e => e.id === id).left;

test('provided data has 15 events, 9 tickets and one full workshop', () => {
  assert.equal(rows.length, 15);
  assert.equal(registrations.length, 9);
  assert.equal(seats(rows,'EV11'), 0);
  assert.deepEqual(rows.filter(e=>e.left===0).map(e=>e.id), ['EV11']);
  assert.equal(filterEvents(rows,{available:true}).length, 14);
});
test('search is trimmed, case-insensitive and combined with every filter', () => {
  const filters = {query:'  CLOUD ',day:'2027-02-12',category:'Workshop'};
  assert.deepEqual(filterEvents(rows,filters).map(e=>e.id), ['EV11']);
  assert.equal(filterEvents(rows,{...filters,available:true}).length,0);
  assert.deepEqual(filterEvents(rows,{day:'2027-02-13',category:'Technical',available:true})
    .map(e=>e.id), ['EV04','EV05']);
  assert.equal(filterEvents(rows,{}).length,15);
});
test('cancellation frees a seat, a new registration takes one', () => {
  const changed = registrations.map(r=>r.registration_id==='R001'?{...r,status:'Cancelled'}:r);
  changed.push({event_id:'EV02'});
  const next = catalogueRows({events,registrations:changed});
  assert.equal(seats(next,'EV11'),1);
  assert.equal(seats(next,'EV02'),78);
});
test('one team ticket counts once and optional people mode deduplicates leader', () => {
  assert.equal(seats(rows,'EV01'),59);
  const members = [{event_id:'EV01',user_id:'U10',team_member_ids:'U10;U11;U12'}];
  assert.equal(seats(catalogueRows({events,registrations:members},'people'),'EV01'),57);
});
test('server counts win and incomplete data does not advertise capacity', () => {
  assert.equal(catalogueRows([{...events[0],availableSeats:3}])[0].left,3);
  assert.equal(catalogueRows(events)[0].left,null);
  assert.equal(catalogueRows([{...events[0],available_seats:-2}])[0].mismatch,true);
});
