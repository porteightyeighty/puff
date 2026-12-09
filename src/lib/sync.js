import { writable, get } from 'svelte/store';

const read = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } };
const save = (k, v) => localStorage.setItem(k, JSON.stringify(v));
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

// The log id is the only key to the data: from the link (#<uuid>), else this device's last one, else a new one.
export function logId() {
  const fromHash = location.hash.slice(1);
  const id = UUID.test(fromHash) ? fromHash : read('puff.log', null) ?? crypto.randomUUID();
  if (id !== read('puff.log', null)) {
    // Opening a different log's link: drop the old log's cache so the two don't mix. The outbox stays:
    // each entry carries its log, so unsent taps still reach the log they belong to.
    save('puff.events', []);
    save('puff.log', id);
  }
  if (location.hash.slice(1) !== id) history.replaceState(null, '', `#${id}`);
  return id;
}

const log = logId();
// In memory, not stored: each page load pulls the whole log once, so a cache another tab overwrote heals on reload.
let seq = 0;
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
    for (const l of new Set(out.map((e) => e.log ?? log))) {
      const batch = out.filter((e) => (e.log ?? log) === l);
      const r = await fetch(`/api/logs/${l}/events`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(batch) });
      if (!r.ok) throw new Error(`push ${r.status}`);
      const sent = new Set(batch.map((e) => e.id));
      save('puff.outbox', read('puff.outbox', []).filter((e) => !sent.has(e.id))); // keep anything added mid-request
    }
    const r = await fetch(`/api/logs/${log}/events?since=${seq}`);
    if (!r.ok) throw new Error(`pull ${r.status}`);
    const res = await r.json();
    merge(res.events);
    if (res.seq) seq = res.seq; // server sends 0 when nothing is new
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
  save('puff.outbox', [...read('puff.outbox', []), { ...e, log }]);
  merge([e]);
  sync();
}

addEventListener('online', sync);
document.addEventListener('visibilitychange', () => document.visibilityState === 'visible' && sync());
sync();
