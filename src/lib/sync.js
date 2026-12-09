import { writable, get } from 'svelte/store';

const read = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } };
const save = (k, v) => localStorage.setItem(k, JSON.stringify(v));
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

// The log id is the only key to the data: from the link (#<uuid>), else this device's last one, else a new one.
export function logId() {
  const fromHash = location.hash.slice(1);
  const id = UUID.test(fromHash) ? fromHash : read('puff.log', null) ?? crypto.randomUUID();
  if (id !== read('puff.log', null)) {
    // Opening a different log's link: drop the old log's cache so the two don't mix.
    save('puff.events', []); save('puff.outbox', []); save('puff.seq', 0);
    save('puff.log', id);
  }
  if (location.hash.slice(1) !== id) history.replaceState(null, '', `#${id}`);
  return id;
}

const log = logId();
export const events = writable(read('puff.events', []));
export const syncError = writable(false);
events.subscribe((evs) => save('puff.events', evs));

const merge = (incoming) => events.update((evs) => {
  const have = new Set(evs.map((e) => e.id));
  return [...evs, ...incoming.filter((e) => !have.has(e.id))];
});

let running = false, again = false;
export async function sync() {
  if (running) return void (again = true);
  running = true;
  try {
    const out = read('puff.outbox', []);
    if (out.length) {
      const r = await fetch(`/api/logs/${log}/events`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(out) });
      if (!r.ok) throw new Error(`push ${r.status}`);
      const sent = new Set(out.map((e) => e.id));
      save('puff.outbox', read('puff.outbox', []).filter((e) => !sent.has(e.id))); // keep anything added mid-request
    }
    const r = await fetch(`/api/logs/${log}/events?since=${read('puff.seq', 0)}`);
    if (!r.ok) throw new Error(`pull ${r.status}`);
    const { events: incoming, seq } = await r.json();
    merge(incoming);
    if (seq) save('puff.seq', seq); // server sends 0 when nothing is new
    syncError.set(false);
  } catch {
    syncError.set(true); // events stay in the outbox; the next trigger retries
  } finally {
    running = false;
    if (again) { again = false; sync(); }
  }
}

// Every local change goes through here: shown at once, sent when possible.
export function act(event) {
  const e = { id: crypto.randomUUID(), ts: Date.now(), ...event };
  save('puff.outbox', [...read('puff.outbox', []), e]);
  merge([e]);
  sync();
}

addEventListener('online', sync);
document.addEventListener('visibilitychange', () => document.visibilityState === 'visible' && sync());
sync();
