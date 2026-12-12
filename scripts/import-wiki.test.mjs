import { expect, test } from 'vitest';
import { emblemsToFetch, formatUses } from './import-wiki.mjs';

test('uses keeps the wiki word, and a blank restoration keeps the bare count', () => {
  expect(formatUses('3', 'Encounter')).toBe('3 per encounter');
  expect(formatUses('3', '')).toBe('3');
  expect(formatUses('', 'Encounter')).toBe('');
});

test('emblems already on disk are never fetched again', () => {
  const entries = [{ icon: 'Culture_Aedyr.png' }, { icon: 'Background_hunter.png' }];
  const onDisk = new Set(['Culture_Aedyr.png', 'Background_hunter.png']);
  expect(emblemsToFetch(entries, onDisk)).toEqual([]);
  expect(emblemsToFetch(entries, new Set())).toEqual(entries);
  expect(emblemsToFetch([{ icon: '' }], new Set())).toEqual([]);
});
