import { expect, test } from 'vitest';
import type { Removal } from '../rules/build';
import type { MovedPick } from '../rules/picks';
import { removedMessage } from './removedMessage';
import { movedMessage, noticeMessage } from './movedMessage';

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

test('a rearranged link that also lost picks says both in one notice, the removal first', () => {
  const moved: MovedPick[] = [{ level: 1, type: 'ability', id: 6, shownAt: 1 }];

  expect(noticeMessage([removal(0)], moved)).toBe(
    `Removed: Level 1 Ability 1. ${movedMessage(moved)}`,
  );
});

test('the joined notice names no pick twice and keeps a long removal list intact', () => {
  const removed = Array.from({ length: 7 }, (_, index) => removal(index));
  const moved: MovedPick[] = [{ level: 1, type: 'ability', id: 6, shownAt: 1 }];

  expect(noticeMessage(removed, moved)).toBe(
    'Removed: Level 1 Ability 1, Level 2 Ability 2, Level 3 Ability 3, Level 4 Ability 4, Level 5 Ability 5 and 2 more. This link included picks the planner had to rearrange. Your character may differ slightly.',
  );
});

test('a notice with only one fact stays that fact alone', () => {
  const moved: MovedPick[] = [{ level: 1, type: 'ability', id: 6, shownAt: 1 }];

  expect(noticeMessage([removal(0)], [])).toBe('Removed: Level 1 Ability 1');
  expect(noticeMessage([], moved)).toBe(movedMessage(moved));
  expect(noticeMessage([], [])).toBeNull();
});
