import type { ClassKey } from '../data/types';

/**
 * The plan's "Picks per level" table. A druid and a priest pick one first level spell at creation and
 * gain every higher tier automatically, so they get one pick at level 1 and none after. A chanter's
 * invocation count follows the table: 1 at level 1, 0 at odd levels from 3, and 1 at even levels.
 */
function abilityPicks(classKey: ClassKey, level: number): number {
  const odd = level % 2 === 1;
  switch (classKey) {
    case 'wizard':
      return level === 1 ? 4 : odd ? 2 : 1;
    case 'cipher':
      return odd ? 2 : 1;
    case 'chanter':
      return odd ? (level === 1 ? 1 : 0) : 1;
    case 'druid':
    case 'priest':
      return level === 1 ? 1 : 0;
    default:
      return odd ? 1 : 0;
  }
}

/** A phrase is only offered on a level the wiki lists one for: level 1 gives two, odd levels up to 15 give one. */
function phrasePicks(classKey: ClassKey, level: number): number {
  if (classKey !== 'chanter') return 0;
  if (level === 1) return 2;
  return level % 2 === 1 && level <= 15 ? 1 : 0;
}

export function picksAt(
  classKey: ClassKey,
  level: number,
): { abilities: number; phrases: number; talents: number } {
  return {
    abilities: abilityPicks(classKey, level),
    phrases: phrasePicks(classKey, level),
    talents: level % 2 === 0 ? 1 : 0,
  };
}
