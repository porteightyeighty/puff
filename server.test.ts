import { test, expect } from 'bun:test';
process.env.PORT = '0';
process.env.DB = ':memory:';
const { server } = await import('./server.ts');


const base = `http://localhost:${server.port}/api/logs`;
const log = () => crypto.randomUUID();
const tap = (kind = 'vape') => ({ id: crypto.randomUUID(), ts: Date.now(), type: 'tap', kind });
const post = (l: string, body: unknown) =>
  fetch(`${base}/${l}/events`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
const get = async (l: string, since = 0) => (await fetch(`${base}/${l}/events?since=${since}`)).json();

test('round trip', async () => {
  const l = log(), t = tap();
  expect((await post(l, [t])).status).toBe(200);
  const r = await get(l);
  expect(r.events).toEqual([t]);
  expect(r.seq).toBeGreaterThan(0);
});

test('idempotent', async () => {
  const l = log(), t = tap();
  await post(l, [t]);
  await post(l, [t]);
  expect((await get(l)).events).toHaveLength(1);
});

test('since', async () => {
  const l = log(), a = tap(), b = tap('gum');
  await post(l, [a]);
  const { seq } = await get(l);
  await post(l, [b]);
  expect((await get(l, seq)).events).toEqual([b]);
});

test('undo accepted', async () => {
  const l = log(), u = { id: crypto.randomUUID(), ts: 1, type: 'undo', target: crypto.randomUUID() };
  expect((await post(l, [u])).status).toBe(200);
});

test('rejects garbage', async () => {
  expect((await post('nope', [tap()])).status).toBe(400);
  const l = log();
  const bad = [
    [{ ...tap(), type: 'smoke' }],
    [{ ...tap(), kind: 'cig' }],
    [{ id: crypto.randomUUID(), ts: 1, type: 'undo' }],
    [{ ...tap(), ts: 'x' }],
    [{ ...tap(), id: 'not-a-uuid' }],
    { not: 'array' },
    [tap(), { ...tap(), kind: 'cig' }],
  ];
  for (const b of bad) expect((await post(l, b)).status).toBe(400);
  expect((await get(l)).events).toEqual([]);
});

test('future timestamps are capped at server time', async () => {
  const l = log(), t = { ...tap(), ts: Date.now() + 1e12 };
  await post(l, [t]);
  expect((await get(l)).events[0].ts).toBeLessThanOrEqual(Date.now());
});
