import type { MovedPick } from '../rules/picks';
import type { Removal } from '../rules/build';
import { removedMessage } from './removedMessage';

/**
 * The notice for a link the planner had to rearrange, in one plain sentence: the player is never
 * asked to work out which pick moved. Null when nothing moved.
 */
export function movedMessage(moved: MovedPick[]): string | null {
  if (moved.length === 0) return null;
  return 'This link included picks the planner had to rearrange. Your character may differ slightly.';
}

/**
 * The one notice for a link that was opened: what it lost, then what was rearranged, as plain
 * sentences in that order. A rearranged pick is nearly always a dropped pick found again among the
 * grants, so both facts usually apply and the player must read both in the one toast. Null when the
 * link changed nothing.
 */
export function noticeMessage(removed: Removal[], moved: MovedPick[]): string | null {
  const parts = [removedMessage(removed), movedMessage(moved)].filter((part) => part !== null);
  if (parts.length === 0) return null;
  // The removal list ends without a full stop, so one is added where the two sentences meet.
  return parts.map((part, index) => (index < parts.length - 1 ? `${part}.` : part)).join(' ');
}

/** The levels whose picks changed, each listed once, in order. */
export function movedLevels(moved: MovedPick[]): number[] {
  return [...new Set(moved.map((item) => item.level))].sort((a, b) => a - b);
}
