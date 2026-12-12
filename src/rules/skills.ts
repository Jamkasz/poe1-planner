import { DATA } from '../data';
import { SKILL_KEYS } from '../data/types';
import type { SkillKey } from '../data/types';
import type { Character } from './build';

// Ranks added at one level, not the running total.
function ranksAddedAt(c: Character, key: SkillKey, level: number): number {
  return c.levels[level - 1]?.skills[key] ?? 0;
}

export function skillRank(c: Character, key: SkillKey, level: number): number {
  let rank = 0;
  for (let current = 1; current <= level; current += 1) {
    rank += ranksAddedAt(c, key, current);
  }
  return rank;
}

/** Total cost of a skill's ranks: 1 + 2 + ... + rank = rank * (rank + 1) / 2. */
function skillCost(rank: number): number {
  return (rank * (rank + 1)) / 2;
}

export function skillPointsLeft(c: Character, level: number): number {
  let spent = 0;
  for (const key of SKILL_KEYS) spent += skillCost(skillRank(c, key, level));
  return 6 * (level - 1) - spent;
}

export function skillTotal(c: Character, key: SkillKey, level: number): number {
  const klass = DATA.classes.find((item) => item.id === c.classId);
  const background = DATA.backgrounds.find((item) => item.id === c.backgroundId);
  return (
    skillRank(c, key, level) +
    (klass?.skillBonus[key] ?? 0) +
    (background?.skillBonus[key] ?? 0)
  );
}

export function canRaiseSkill(c: Character, key: SkillKey, level: number): boolean {
  if (!Number.isInteger(level) || level < 1 || level > c.levels.length) return false;

  // A rank bought early raises the cost of every later rank of the same skill, so the check
  // must look all the way to level 16, not just at the level being changed.
  const levels = c.levels.map((entry, index) =>
    index === level - 1
      ? { ...entry, skills: { ...entry.skills, [key]: entry.skills[key] + 1 } }
      : entry,
  );
  const hypothetical: Character = { ...c, levels };
  for (let current = level; current <= levels.length; current += 1) {
    if (skillPointsLeft(hypothetical, current) < 0) return false;
  }
  return true;
}

export function canLowerSkill(c: Character, key: SkillKey, level: number): boolean {
  return ranksAddedAt(c, key, level) > 0;
}
