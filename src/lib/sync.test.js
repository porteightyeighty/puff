import { test, expect, beforeAll } from 'bun:test';

// Browser stand-ins so sync.js can load under bun; fetch goes to a real server.
let server, base;
beforeAll(async () => {
  process.env.PORT = '0'; process.env.DB = ':memory:';
  ({ server } = await import('../../server.ts'));
  base = `http://localhost:${server.port}`;
});


const store = new Map();
globalThis.localStorage = { getItem: (k) => store.get(k) ?? null, setItem: (k, v) => store.set(k, String(v)) };
globalThis.location = { hash: '' };
globalThis.history = { replaceState: (_s, _t, u) => (location.hash = u) };
globalThis.document = { addEventListener() {}, visibilityState: 'visible' };
globalThis.addEventListener = () => {};
globalThis.navigator = { onLine: true };
const realFetch = fetch;
globalThis.fetch = (u, o) => realFetch(base + u, o);

const set = (k, v) => localStorage.setItem(k, JSON.stringify(v));
const until = async (f) => { for (let i = 0; i < 100 && !(await f()); i++) await Bun.sleep(10); return f(); };
const serverEvents = async (log) => (await (await realFetch(`${base}/api/logs/${log}/events?since=0`)).json()).events;
const tap = () => ({ id: crypto.randomUUID(), ts: 1, type: 'tap', kind: 'vape' });
let n = 0;
const load = () => import(`./sync.js?${n++}`); // fresh module = a fresh page

test('page load pulls everything even with a stale saved seq', async () => {
  const log = crypto.randomUUID(), t = tap();
  await realFetch(`${base}/api/logs/${log}/events`, { method: 'POST', body: JSON.stringify([t]) });
  store.clear(); location.hash = '#' + log;
  set('puff.log', log); set('puff.events', []); set('puff.outbox', []); set('puff.seq', 1e9);
  const { events } = await load();
  let evs; events.subscribe((v) => (evs = v));
  expect(await until(() => evs.some((e) => e.id === t.id))).toBe(true);
});

test('switching logs still sends the old log\'s unsent taps', async () => {
  const old = crypto.randomUUID(), next = crypto.randomUUID(), t = tap();
  store.clear(); location.hash = '#' + next;
  set('puff.log', old); set('puff.events', [t]); set('puff.outbox', [{ ...t, log: old }]); set('puff.seq', 0);
  await load();
  expect(await until(async () => (await serverEvents(old)).some((e) => e.id === t.id))).toBe(true);
});
