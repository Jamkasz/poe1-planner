import { expect, test } from 'vitest';
import { formatUses } from './import-wiki.mjs';

test('uses keeps the wiki word, and a blank restoration keeps the bare count', () => {
  expect(formatUses('3', 'Encounter')).toBe('3 per encounter');
  expect(formatUses('3', '')).toBe('3');
  expect(formatUses('', 'Encounter')).toBe('');
});
