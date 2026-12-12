import type { ClassKey } from '../data/types';

const CASTERS: ClassKey[] = ['wizard', 'cipher', 'chanter', 'druid', 'priest'];

/** Druids and priests pick one first level spell at creation and gain every higher tier, so they get one pick at level 1. */
const FIRST_SPELL_PICKERS: ClassKey[] = ['druid', 'priest'];

export function picksAt(
  classKey: ClassKey,
  level: number,
): { abilities: number; phrases: number; talents: number } {
  const caster = CASTERS.includes(classKey);
  const firstSpell = FIRST_SPELL_PICKERS.includes(classKey) && level === 1;
  return {
    abilities: firstSpell || (!caster && level % 2 === 1) ? 1 : 0,
    phrases: 0,
    talents: level % 2 === 0 ? 1 : 0,
  };
}
