import { DATA } from '../data';
import type { SkillKey } from '../data/types';
import { newCharacter } from './build';
import type { Character } from './build';
import { canLowerSkill, canRaiseSkill, skillPointsLeft, skillRank, skillTotal } from './skills';

const withSkills = (adds: [number, SkillKey, number][]): Character => {
  const c = newCharacter();
  const levels = c.levels.map((level) => ({ ...level, skills: { ...level.skills } }));
  for (const [level, key, n] of adds) levels[level - 1]!.skills[key] = n;
  return { ...c, levels };
};

test('no points at level 1, 6 at level 2', () => {
  const c = newCharacter();
  expect(skillPointsLeft(c, 1)).toBe(0);
  expect(skillPointsLeft(c, 2)).toBe(6);
  expect(canRaiseSkill(c, 'lore', 1)).toBe(false);
});

test('three ranks cost 1+2+3', () => {
  const c = withSkills([[2, 'athletics', 3]]);
  expect(skillPointsLeft(c, 2)).toBe(0);
  expect(skillPointsLeft(c, 3)).toBe(6);
  expect(skillRank(c, 'athletics', 5)).toBe(3);
  expect(canRaiseSkill(c, 'stealth', 2)).toBe(false);
});

test('total adds class and background bonus', () => {
  const c = { ...withSkills([[2, 'athletics', 1]]), classId: 1 }; // barbarian: athletics +2
  const background = DATA.backgrounds.find((item) => item.id === c.backgroundId);
  const bonus = background?.skillBonus.athletics ?? 0;
  expect(skillTotal(c, 'athletics', 2)).toBe(1 + 2 + bonus);
});

test('raising early is blocked when it would overdraw a later level', () => {
  const c = withSkills([[3, 'lore', 4]]); // 1+2+3+4 = 10 of the 12 points available by level 3
  expect(skillPointsLeft(c, 2)).toBe(6);
  expect(skillPointsLeft(c, 3)).toBe(2);
  expect(canRaiseSkill(c, 'lore', 2)).toBe(false); // lore would reach rank 5 by level 3 = 15 points > 12
  expect(canRaiseSkill(c, 'stealth', 2)).toBe(true); // 10 + 1 = 11 <= 12
  expect(canRaiseSkill(c, 'stealth', 3)).toBe(true);
});

test('can only lower ranks added at that level', () => {
  const c = withSkills([[2, 'lore', 1]]);
  expect(canLowerSkill(c, 'lore', 2)).toBe(true);
  expect(canLowerSkill(c, 'lore', 3)).toBe(false);
});
