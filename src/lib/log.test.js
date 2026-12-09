import { test, expect } from 'bun:test';
process.env.TZ = 'Europe/London'; // fixed zone so the DST case is real
import { fold, daysSince } from './log.js';
const tap = (id, ts, kind) => ({ id, ts, type: 'tap', kind });
const undo = (id, ts, target) => ({ id, ts, type: 'undo', target });

test('empty', () => expect(fold([])).toEqual({ vape: null, gum: null, last: null }));
test('latest per kind', () => expect(fold([tap('a', 1, 'vape'), tap('b', 2, 'gum'), tap('c', 3, 'vape')])).toEqual({ vape: 3, gum: 2, last: 'c' }));
test('out of order arrival', () => expect(fold([tap('c', 3, 'vape'), tap('a', 1, 'vape')]).vape).toBe(3));
test('undo removes target', () => expect(fold([tap('a', 1, 'vape'), tap('b', 2, 'vape'), undo('u', 3, 'b')])).toEqual({ vape: 1, gum: null, last: 'a' }));
test('double undo walks back', () => expect(fold([tap('a', 1, 'gum'), tap('b', 2, 'vape'), undo('u1', 3, 'b'), undo('u2', 4, 'a')])).toEqual({ vape: null, gum: null, last: null }));
test('undo of unknown id is ignored', () => expect(fold([tap('a', 1, 'gum'), undo('u', 2, 'zz')]).gum).toBe(1));
const at = (y, m, d, h = 12, min = 0) => new Date(y, m - 1, d, h, min).getTime();
test('daysSince counts calendar days, not 24h blocks', () => {
  expect(daysSince(at(2026, 12, 9, 0, 1), at(2026, 12, 9, 23, 59))).toBe(0);
  expect(daysSince(at(2026, 12, 8, 23, 59), at(2026, 12, 9, 0, 1))).toBe(1);
  expect(daysSince(at(2026, 12, 6, 8), at(2026, 12, 9, 20))).toBe(3);
});
test('daysSince across a DST change', () => {
  expect(daysSince(at(2026, 3, 28, 12), at(2026, 3, 30, 0, 30))).toBe(2); // clocks go forward 29 Mar
  expect(daysSince(at(2026, 10, 24, 23), at(2026, 10, 26, 0, 30))).toBe(2); // clocks go back 25 Oct
});
