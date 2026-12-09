import { Database } from 'bun:sqlite';
import { resolve } from 'path';

const db = new Database(process.env.DB ?? 'puff.db');
db.run(`CREATE TABLE IF NOT EXISTS events (
  seq INTEGER PRIMARY KEY AUTOINCREMENT, log TEXT NOT NULL, id TEXT NOT NULL UNIQUE, body TEXT NOT NULL)`);
db.run('CREATE INDEX IF NOT EXISTS events_log ON events(log, seq)');
const insert = db.prepare('INSERT OR IGNORE INTO events (log, id, body) VALUES (?, ?, ?)');
const since = db.prepare('SELECT seq, body FROM events WHERE log = ? AND seq > ? ORDER BY seq');
const insertAll = db.transaction((log: string, evs: any[]) => evs.forEach((e) => insert.run(log, e.id, JSON.stringify(e))));

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const valid = (e: any) =>
  e && UUID.test(e.id) && Number.isFinite(e.ts) &&
  ((e.type === 'tap' && (e.kind === 'vape' || e.kind === 'gum')) || (e.type === 'undo' && UUID.test(e.target)));
// Store only the known fields so clients can't stash arbitrary payloads.
// A future ts (fast phone clock or a forged event) would freeze the counter, so cap it at server time.
const clean = (e: any) => {
  const ts = Math.min(e.ts, Date.now());
  return e.type === 'tap' ? { id: e.id, ts, type: e.type, kind: e.kind } : { id: e.id, ts, type: e.type, target: e.target };
};

const DIST = resolve('dist');

export const server = Bun.serve({
  port: Number(process.env.PORT ?? 3000),
  maxRequestBodySize: 1024 * 1024,
  async fetch(req) {
    const url = new URL(req.url);
    const m = url.pathname.match(/^\/api\/logs\/([^/]+)\/events$/);
    if (m) {
      const log = m[1];
      if (!UUID.test(log)) return new Response('bad log id', { status: 400 });
      if (req.method === 'POST') {
        const evs = await req.json().catch(() => null);
        if (!Array.isArray(evs) || evs.length > 5000 || !evs.every(valid)) return new Response('bad events', { status: 400 });
        insertAll(log, evs.map(clean));
        return Response.json({ ok: true });
      }
      const rows = since.all(log, Number(url.searchParams.get('since')) || 0) as { seq: number; body: string }[];
      return Response.json({ events: rows.map((r) => JSON.parse(r.body)), seq: rows.at(-1)?.seq ?? 0 });
    }
    // Static files from dist/, SPA fallback to index.html.
    const path = resolve(DIST, '.' + decodeURIComponent(url.pathname));
    const file = Bun.file(path.startsWith(DIST + '/') ? path : `${DIST}/index.html`);
    // Only /assets/ names carry a content hash; everything else must be revalidated or updates go unseen.
    const headers = url.pathname.startsWith('/assets/') ? {} : { 'Cache-Control': 'no-cache' };
    return new Response((await file.exists()) ? file : Bun.file(`${DIST}/index.html`), { headers });
  },
});
console.log(`puff on :${server.port}`);
