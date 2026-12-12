import type { ClassKey } from '../data/types';

const CASTERS: ClassKey[] = ['wizard', 'cipher', 'chanter', 'druid', 'priest'];

export function picksAt(
  classKey: ClassKey,
  level: number,
): { abilities: number; phrases: number; talents: number } {
  const caster = CASTERS.includes(classKey);
  return {
    abilities: !caster && level % 2 === 1 ? 1 : 0,
    phrases: 0,
    talents: level % 2 === 0 ? 1 : 0,
  };
}
