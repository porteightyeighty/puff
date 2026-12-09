# Puff

Phone web app: time since last vape, time since last nicotine gum, undo, synced across devices by link.

    bun install && bun test        # tests
    bun run build && bun server.ts # local, http://localhost:3000

## Deploy (Railway)

Push to `main` deploys. Settings not in `railway.json`:

- `RAILPACK_NO_SPA=1`: otherwise Railpack serves `dist/` with Caddy and `server.ts` never runs (no API).
- `DB=/data/puff.db` on a volume mounted at `/data`.
- Wait for CI is on: deploys wait for GitHub checks on the commit, if there are any.
