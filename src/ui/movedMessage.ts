import type { MovedPick } from '../rules/picks';

/**
 * The notice for a link the planner had to rearrange, in one plain sentence: the player is never
 * asked to work out which pick moved. Null when nothing moved.
 */
export function movedMessage(moved: MovedPick[]): string | null {
  if (moved.length === 0) return null;
  return 'This link included picks the planner had to rearrange. Your character may differ slightly.';
}

/** The levels whose picks changed, each listed once, in order. */
export function movedLevels(moved: MovedPick[]): number[] {
  return [...new Set(moved.map((item) => item.level))].sort((a, b) => a - b);
}
