# Puff

Phone web app: did I vape / have nicotine gum today, day streaks for each, undo, synced across devices by link.

    bun install && bun test        # tests
    bun run build && bun server.ts # local, http://localhost:3000

## Deploy (Railway)

Push to `main` deploys (it waits for GitHub checks on the commit, if there are any).
All Railway settings live in `.railway/railway.ts`: sleep when idle, the volume at `/data`, `DB`, and
`RAILPACK_NO_SPA=1` (without it Railpack serves `dist/` with Caddy and the API never runs).

    railway config plan    # preview changes to Railway
    railway config apply   # apply them
