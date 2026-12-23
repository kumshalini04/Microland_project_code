// Standalone development preview only. The team's app imports src/EventCatalogue.jsx directly.
import React, {useRef, useState} from 'react';
import {createRoot} from 'react-dom/client';
import Papa from 'papaparse';
import eventsCSV from './data/events.csv?raw';
import ticketsCSV from './data/registrations.csv?raw';
import EventCatalogue from '../src/EventCatalogue.jsx';

const read = csv => Papa.parse(csv, {header:true, skipEmptyLines:true}).data;
const events = read(eventsCSV);
const sample = {events, registrations: read(ticketsCSV)};
const loadSample = () => sample;
const live = new URLSearchParams(location.search).has('live');

function Preview() {
  const dialog = useRef(null);
  const [selected,setSelected] = useState(null);
  function inspect(id) {
    setSelected(events.find(e => e.event_id === id));
    dialog.current.showModal();
  }
  return <>
    {!live && <div className="preview">Catalogue preview · Provided CSV data · Registrations are read-only</div>}
    <EventCatalogue loadEvents={live ? undefined : loadSample} onDetails={live ? undefined : inspect}/>
    <dialog ref={dialog}>
      {selected && <>
        <small>Event details preview · {selected.event_id}</small>
        <h2>{selected.event_name}</h2>
        <p>{selected.date} · {selected.start_time} – {selected.end_time}</p>
        <p>{selected.venue} · Capacity {selected.capacity}</p>
      </>}
      <form method="dialog"><button>Back to catalogue</button></form>
    </dialog>
  </>;
}

createRoot(document.getElementById('root')).render(<Preview/>);
