import type { AttrKey } from '../data/types';
import { attrTotal } from './attrs';
import { newCharacter } from './build';
import type { Character } from './build';
import { derivedStats } from './stats';

function characterWithTotals(classId: number, totals: Record<AttrKey, number>): Character {
  const base = newCharacter();
  const attrs = { ...base.attrs };
  for (const key of Object.keys(totals) as AttrKey[]) {
    const bonus = attrTotal(base, key) - base.attrs[key];
    attrs[key] = totals[key] - bonus;
  }
  return { ...base, classId, attrs };
}

const allTen: Record<AttrKey, number> = { mig: 10, con: 10, dex: 10, per: 10, int: 10, res: 10 };

test('barbarian level 1, all totals 10', () => {
  const stats = derivedStats(characterWithTotals(1, allTen), 1);
  expect(stats).toEqual({
    endurance: 48,
    health: 288,
    accuracy: 25,
    deflection: 15,
    fortitude: 20,
    reflex: 20,
    will: 20,
  });
});

test('fighter level 4 with mixed totals', () => {
  const totals: Record<AttrKey, number> = { mig: 15, con: 12, dex: 10, per: 13, int: 10, res: 8 };
  const stats = derivedStats(characterWithTotals(5, totals), 4);
  expect(stats).toEqual({
    endurance: 92,
    health: 462,
    accuracy: 42,
    deflection: 37,
    fortitude: 43,
    reflex: 35,
    will: 25,
  });
});

test('wizard level 16, all totals 10', () => {
  const stats = derivedStats(characterWithTotals(11, allTen), 16);
  expect(stats.endurance).toBe(216);
  expect(stats.health).toBe(864);
  expect(stats.accuracy).toBe(65);
  expect(stats.deflection).toBe(55);
  expect(stats.fortitude).toBe(65);
});
