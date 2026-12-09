// Latest live (not undone) tap per kind, plus the latest live tap overall (what undo targets).
export function fold(events) {
  const undone = new Set(events.filter((e) => e.type === 'undo').map((e) => e.target));
  const live = events.filter((e) => e.type === 'tap' && !undone.has(e.id)).sort((a, b) => a.ts - b.ts);
  const latest = (kind) => live.findLast((e) => e.kind === kind)?.ts ?? null;
  return { vape: latest('vape'), gum: latest('gum'), last: live.at(-1)?.id ?? null };
}

// Calendar days between two times in the phone's time zone: 0 = same day, 1 = yesterday.
// Counting via local midnights (and rounding) keeps 23h/25h DST days from skewing it.
export function daysSince(ts, now) {
  const midnight = (t) => { const d = new Date(t); return new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime(); };
  return Math.round((midnight(now) - midnight(ts)) / 86_400_000);
}
