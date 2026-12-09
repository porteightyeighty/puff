# Puff Tracker Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

(On execution, copy this file to `/home/matt/dev/puff/docs/superpowers/plans/2026-12-09-puff-tracker.md`.)

**Goal:** A mobile PWA with two buttons, "Vaped" and "Gum". It shows when each last happened and the streak since then (time since last vape, time since last gum). It has an "Undo last" button and syncs across devices.

**Architecture:** This copies splitee's stack and pattern (`/home/matt/dev/splitee`), cut down. The client keeps an append-only event log in localStorage plus an outbox, and pushes and pulls against a Bun server. The server stores events in SQLite, keyed by a log UUID that works as the capability link (`/#<uuid>`), the same way splitee's trip ids do. Opening the same link on another phone shares the log. There are no accounts.

**Tech Stack:** Svelte 5, Vite 8, vite-plugin-pwa, Bun (server + `bun test`), `bun:sqlite`, Railway (deploy, as in splitee).

**Spec:** the user's request in this session and their answers: two separate streaks, a synced server, and undo of the last tap.

## Global Constraints

- Project dir: `/home/matt/dev/puff` (new, with `git init`).
- Same dependency versions as `splitee/package.json`. Add no other dependencies.
- Event shape (client and server): `{ id: uuid, ts: number /*ms epoch*/, type: 'tap', kind: 'vape'|'gum' }` or `{ id, ts, type: 'undo', target: uuid }`.
- A "streak" is `now - ts of the last non-undone tap of that kind`. With no tap it shows "No vape logged" / "No gum logged".
- Mobile-first: buttons at least 64px tall, one screen, no scrolling at 360×640.

## Review Focus

1. **Undo pressed twice:** the second undo removes the tap before that one, not the same tap again. Test in Task 1.
2. **Undo with nothing left:** does nothing and does not crash. Test in Task 1.
3. **Offline tap:** it shows at once, stays in the outbox, and is sent on the next `online` event. The Task 3 manual check covers this.
4. **Events arriving out of order from two phones:** the fold sorts by `ts`, not by arrival. Test in Task 1.
5. **Garbage POST to the server** (bad uuid, unknown type, an undo with no target): 400, nothing stored. Test in Task 2.

---

### Task 1: Event fold + time formatting

**Files:**
- Create: `src/lib/log.js`, `src/lib/log.test.js`, `package.json` (copy splitee's scripts and devDeps minus `fake-indexeddb` and `web-push`)

**Interfaces:**
- Produces: `fold(events) -> { vape: number|null, gum: number|null, last: string|null }` (`vape`/`gum` = ts of the latest live tap; `last` = id of the latest live tap of either kind, the one undo will target).
- Produces: `ago(ms: number) -> string`: `"<1m"`, `"42m"`, `"5h 3m"`, `"3d 4h"`.

- [ ] **Step 1: Write the failing tests** in `src/lib/log.test.js`:

```js
import { test, expect } from 'bun:test';
import { fold, ago } from './log.js';
const tap = (id, ts, kind) => ({ id, ts, type: 'tap', kind });
const undo = (id, ts, target) => ({ id, ts, type: 'undo', target });

test('empty', () => expect(fold([])).toEqual({ vape: null, gum: null, last: null }));
test('latest per kind', () => expect(fold([tap('a', 1, 'vape'), tap('b', 2, 'gum'), tap('c', 3, 'vape')])).toEqual({ vape: 3, gum: 2, last: 'c' }));
test('out of order arrival', () => expect(fold([tap('c', 3, 'vape'), tap('a', 1, 'vape')]).vape).toBe(3));
test('undo removes target', () => expect(fold([tap('a', 1, 'vape'), tap('b', 2, 'vape'), undo('u', 3, 'b')])).toEqual({ vape: 1, gum: null, last: 'a' }));
test('double undo walks back', () => expect(fold([tap('a', 1, 'gum'), tap('b', 2, 'vape'), undo('u1', 3, 'b'), undo('u2', 4, 'a')])).toEqual({ vape: null, gum: null, last: null }));
test('undo of unknown id is ignored', () => expect(fold([tap('a', 1, 'gum'), undo('u', 2, 'zz')]).gum).toBe(1));
test('ago', () => {
  expect(ago(30_000)).toBe('<1m');
  expect(ago(42 * 60_000)).toBe('42m');
  expect(ago((5 * 60 + 3) * 60_000)).toBe('5h 3m');
  expect(ago(((3 * 24 + 4) * 60 + 59) * 60_000)).toBe('3d 4h');
});
```

- [ ] **Step 2:** `bun test src/lib/log.test.js`. Expected: FAIL (module not found).
- [ ] **Step 3:** Implement `fold` and `ago` in `src/lib/log.js`. `fold` builds a Set of undone targets, then scans the live taps sorted by `ts`.
- [ ] **Step 4:** `bun test src/lib/log.test.js`. Expected: all pass.
- [ ] **Step 5:** `git init && git add -A && git commit -m "feat: event fold and ago formatting"` (add a `.gitignore` with `node_modules dist *.db`).

### Task 2: Bun server

**Files:**
- Create: `server.ts`, `server.test.ts`

**Interfaces:**
- Produces: `GET /api/logs/:log/events?since=<seq>` → `{ events: Event[], seq: number }`; `POST /api/logs/:log/events` with body `Event[]` → `{ ok: true }` or 400. Inserts are `INSERT OR IGNORE` on the event id, so a retried POST is harmless. It also serves `dist/` with the SPA fallback.
- Exports `server` (the `Bun.serve` return) so tests can start it on `PORT=0` and `DB=:memory:`.

- [ ] **Step 1: Write failing tests** in `server.test.ts` (start the server via `process.env.PORT='0'; process.env.DB=':memory:'; const { server } = await import('./server.ts')`):
  - `round trip`: POST `[tap]` to log L, then GET `since=0` returns `events: [tap]` and `seq: 1`.
  - `idempotent`: POST the same tap twice. GET returns 1 event.
  - `since`: after 2 POSTs, GET `since=1` returns only the second event.
  - `rejects garbage`: each of these gets 400, and a later GET returns `events: []`. A bad log id (`/api/logs/nope/events`), `type: 'smoke'`, `kind: 'cig'`, an undo without `target`, `ts: 'x'`, a non-array body.
- [ ] **Step 2:** `bun test server.test.ts`. Expected: FAIL.
- [ ] **Step 3:** Implement `server.ts` by copying splitee's `server.ts` events route and static handler. Drop push. Rename trip → log. `valid(e)` checks the event shape from Global Constraints. Keep the 1 MiB body cap and the 5000-event array cap.
- [ ] **Step 4:** `bun test`. Expected: all pass.
- [ ] **Step 5:** Commit `feat: sync server`.

### Task 3: Client sync + UI + PWA

**Files:**
- Create: `src/lib/sync.js`, `src/App.svelte`, `src/main.js`, `src/app.css`, `index.html`, `vite.config.js`, `public/icon.svg`, `public/icon-192.png`, `public/icon-512.png`

**Interfaces:**
- Consumes: `fold`, `ago` (Task 1); the server API (Task 2).
- Produces in `sync.js`: `logId() -> string` reads `location.hash`. Otherwise it reads localStorage `puff.log`. Otherwise it makes `crypto.randomUUID()`. It saves the id to localStorage and writes it into the hash. `events` is a Svelte writable of `Event[]`, cached in localStorage `puff.events`. `act(event)` appends to events and the outbox (`puff.outbox`, `puff.seq`), then calls `sync()`. `sync()` is splitee's `sync()` without IndexedDB: push the outbox, clear it on 2xx, pull `since=seq`, merge by id. `syncError` is a writable boolean.

- [ ] **Step 1:** Write `sync.js` as above. Sync on load, on `online`, on `visibilitychange` → visible, and after each `act`.
- [ ] **Step 2:** Write `App.svelte`. Two cards (Vape, Gum), each with "Last: <local date/time>" and "Streak: <ago>". Buttons: "Vaped now", "Gum now", and "Undo last". Undo is disabled when `fold().last` is null. Undo asks with `confirm()` first, because a mis-tap on undo is the costly one. Re-render every 60s via `setInterval` so streaks tick. Show a small "offline – will sync" line when `syncError` is set. Show a "Copy link" button that puts `location.href` on the clipboard for adding a second phone.
- [ ] **Step 3:** Copy splitee's `vite.config.js` without `importScripts` push. Set name/short_name to `Puff`. Keep the `/api` proxy.
- [ ] **Step 4: Verify.** Run `bun run build && bun server.ts`, then open `http://localhost:3000` in a phone-sized viewport:
  - Tap Vaped: "Streak: <1m" appears. Reload: still there.
  - Open the same URL in a second browser profile: the tap appears there.
  - Turn the network off in devtools, tap Gum: it shows at once with the offline line. Turn the network back on: the line clears, and the other profile gets the tap after it reloads.
  - Undo twice: both taps are gone, and Undo is disabled.
  - `bun test`: all pass.
- [ ] **Step 5:** Commit `feat: mobile UI and sync client`.

### Task 4: Deploy

- [ ] **Step 1:** Use the `use-railway` skill. Create a service from `/home/matt/dev/puff`. Build is `bun install && bun run build`, start is `bun server.ts`. Attach a volume and set `DB=/data/puff.db`.
- [ ] **Step 2: Verify:** open the Railway URL on the phone, tap, and the tap survives a redeploy. Add to the home screen.
- [ ] **Step 3:** Commit any config.

Skipped: accounts/auth (the UUID link is the only secret, as in splitee), logging past times, longest streak, push notifications, charts.
