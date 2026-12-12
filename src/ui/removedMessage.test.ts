import { expect, test } from 'vitest';
import type { Removal } from '../rules/build';
import { removedMessage } from './removedMessage';

function removal(index: number): Removal {
  return { level: index + 1, type: 'ability', name: `Ability ${index + 1}` };
}

test('seven removals show five items and the count left over', () => {
  const removed = Array.from({ length: 7 }, (_, index) => removal(index));

  expect(removedMessage(removed)).toBe(
    'Removed: Level 1 Ability 1, Level 2 Ability 2, Level 3 Ability 3, Level 4 Ability 4, Level 5 Ability 5 and 2 more',
  );
});

test('five removals show every item and no leftover count', () => {
  const removed = Array.from({ length: 5 }, (_, index) => removal(index));

  expect(removedMessage(removed)).toBe(
    'Removed: Level 1 Ability 1, Level 2 Ability 2, Level 3 Ability 3, Level 4 Ability 4, Level 5 Ability 5',
  );
});

test('no removals means no message', () => {
  expect(removedMessage([])).toBeNull();
});
