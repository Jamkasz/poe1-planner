import { DATA } from '../data';
import { ATTR_KEYS } from '../data/types';
import type { AttrKey } from '../data/types';
import type { Character } from './build';
import { gearEffectsForCharacter } from './gearEffects';

export function attrBonus(c: Character, key: AttrKey): number {
  const race = DATA.races.find((item) => item.id === c.raceId);
  const culture = DATA.cultures.find((item) => item.id === c.cultureId);
  return (race?.attrBonus[key] ?? 0) + (culture?.attrBonus[key] ?? 0);
}

export function attrTotal(c: Character, key: AttrKey): number {
  const gearBonus = gearEffectsForCharacter(c)[key]?.value ?? 0;
  return c.attrs[key] + attrBonus(c, key) + gearBonus;
}

export function attrPointsLeft(c: Character): number {
  return 75 - ATTR_KEYS.reduce((sum, key) => sum + c.attrs[key], 0);
}

export function canChangeAttr(c: Character, key: AttrKey, delta: 1 | -1): boolean {
  // A story companion's attributes come from the data file and are never the player's to move.
  if (c.kind === 'companion') return false;
  const base = c.attrs[key];
  if (delta === 1) return base < 18 && attrPointsLeft(c) > 0;
  return base > 3;
}

export function attrEffectText(key: AttrKey, total: number): string[] {
  const d = total - 10;
  const attribute = DATA.attributes.find((item) => item.key === key);
  if (!attribute) return [];
  return attribute.effects.map((effect) => {
    const value = effect.amount * d;
    const sign = value >= 0 ? '+' : '';
    return `${sign}${value}${effect.unit} ${effect.label}`;
  });
}
