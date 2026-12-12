import { test } from 'vitest';
import { expect } from 'vitest';
import type { ClassKey } from '../data/types';
import { picksAt } from './progression';

test.each([
  ['fighter', 1, { abilities: 1, phrases: 0, talents: 0 }],
  ['fighter', 2, { abilities: 0, phrases: 0, talents: 1 }],
  ['rogue', 15, { abilities: 1, phrases: 0, talents: 0 }],
  ['priest', 4, { abilities: 0, phrases: 0, talents: 1 }],
  ['druid', 1, { abilities: 1, phrases: 0, talents: 0 }],
  ['druid', 3, { abilities: 0, phrases: 0, talents: 0 }],
  ['priest', 1, { abilities: 1, phrases: 0, talents: 0 }],
  ['wizard', 1, { abilities: 0, phrases: 0, talents: 0 }],
  ['chanter', 1, { abilities: 0, phrases: 0, talents: 0 }],
] as const)('picksAt(%s, %i)', (key: ClassKey, level: number, want) => {
  expect(picksAt(key, level)).toEqual(want);
});
