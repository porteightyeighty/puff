// Latest live (not undone) tap per kind, plus the latest live tap overall (what undo targets).
export function fold(events) {
  const undone = new Set(events.filter((e) => e.type === 'undo').map((e) => e.target));
  const live = events.filter((e) => e.type === 'tap' && !undone.has(e.id)).sort((a, b) => a.ts - b.ts);
  const latest = (kind) => live.findLast((e) => e.kind === kind)?.ts ?? null;
  return { vape: latest('vape'), gum: latest('gum'), last: live.at(-1)?.id ?? null };
}

export function ago(ms) {
  const m = Math.floor(ms / 60_000), h = Math.floor(m / 60), d = Math.floor(h / 24);
  if (d) return `${d}d ${h % 24}h`;
  if (h) return `${h}h ${m % 60}m`;
  return m ? `${m}m` : '<1m';
}
