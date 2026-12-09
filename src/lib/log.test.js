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
