import { DATA, byId } from '../data';
import { SKILL_KEYS } from '../data/types';
import type { Ability, AbilityKind, ClassKey, Talent } from '../data/types';
import type { Character, LevelPlan, Removal } from './build';
import { picksAt } from './progression';
import { skillPointsLeft } from './skills';

function classKeyOf(c: Character): ClassKey | null {
  return DATA.classes.find((item) => item.id === c.classId)?.key ?? null;
}

/** A druid picks one first level spell at character creation; the wiki marks the tier Optional. */
function druidFirstSpell(c: Character, ability: Ability): boolean {
  const klass = DATA.classes.find((item) => item.id === c.classId);
  return klass?.key === 'druid' && ability.kind === 'spell' && ability.tier === 1;
}

function pickedAtOtherLevel(
  c: Character,
  level: number,
  field: 'abilities' | 'phrases' | 'talents',
  id: number,
): boolean {
  return c.levels.some((entry, index) => index + 1 !== level && entry[field].includes(id));
}

function availableByKind(c: Character, level: number, kind: AbilityKind): Ability[] {
  return DATA.abilities.filter(
    (ability) =>
      ability.classId === c.classId &&
      ability.learn === 'pick' &&
      ability.kind === kind &&
      ability.learnLevel <= level &&
      !pickedAtOtherLevel(c, level, 'abilities', ability.id),
  );
}

function availablePicks(c: Character, level: number): Ability[] {
  return DATA.abilities.filter(
    (ability) =>
      ability.classId === c.classId &&
      ability.kind !== 'phrase' &&
      ability.learnLevel <= level &&
      !pickedAtOtherLevel(c, level, 'abilities', ability.id) &&
      (ability.learn === 'pick' || druidFirstSpell(c, ability)),
  );
}

export function autoAbilities(c: Character, level: number): Ability[] {
  return DATA.abilities.filter(
    (ability) =>
      ability.learn === 'auto' &&
      ability.classId === c.classId &&
      ability.learnLevel <= level &&
      (ability.subId === null || ability.subId === c.subId),
  );
}

/** A "Spiritshift <form>" row is the transformation itself, represented by the chosen form. */
function isFormTransformation(ability: Ability): boolean {
  return ability.name.startsWith('Spiritshift ') && ability.tier === null && ability.subId === null;
}

/** The automatic abilities a level page shows under Granted, without the rows it must not list. */
export function grantedAbilities(c: Character, level: number): Ability[] {
  return autoAbilities(c, level).filter(
    // A form's own Spiritshift row would list every form at level 1 whatever was chosen.
    (ability) => !isFormTransformation(ability) && !druidFirstSpell(c, ability),
  );
}

/**
 * What the Granted section lists at a level: the automatic abilities whose level is this one or,
 * where a whole tier arrives at once, the previous level; and a druid's chosen first level spell,
 * which is a grant once picked.
 */
export function grantedAtLevel(c: Character, level: number): Ability[] {
  const shown = grantedAbilities(c, level);
  const current = shown.filter((ability) => ability.learnLevel === level);
  // Druids and priests gain a whole tier at once. When a level adds no new grant (16, say), the
  // previous level's tier stays listed for one more level so the player can still read it.
  const earlier = level > 1 ? shown.filter((ability) => ability.learnLevel === level - 1) : [];
  const first = knownDruidFirstSpell(c);
  return level === 1 && first ? [first, ...current] : [...current, ...earlier];
}

/** The druid's chosen first level spell, shown under Granted once it is picked. */
export function knownDruidFirstSpell(c: Character): Ability | null {
  for (const entry of c.levels) {
    for (const id of entry.abilities) {
      const ability = byId(DATA.abilities, id);
      if (ability && druidFirstSpell(c, ability)) return ability;
    }
  }
  return null;
}

export function knownAbilityIds(c: Character, throughLevel: number): Set<number> {
  const ids = new Set<number>();
  c.levels.forEach((entry, index) => {
    if (index + 1 > throughLevel) return;
    for (const id of entry.abilities) ids.add(id);
    for (const id of entry.phrases) ids.add(id);
  });
  for (const ability of DATA.abilities) {
    if (
      ability.learn === 'auto' &&
      ability.classId === c.classId &&
      ability.learnLevel <= throughLevel &&
      (ability.subId === null || ability.subId === c.subId)
    ) {
      ids.add(ability.id);
    }
  }
  return ids;
}

export function knownTalentIds(c: Character, throughLevel: number): Set<number> {
  const ids = new Set<number>();
  c.levels.forEach((entry, index) => {
    if (index + 1 > throughLevel) return;
    for (const id of entry.talents) ids.add(id);
  });
  return ids;
}

export function availableAbilities(c: Character, level: number): Ability[] {
  return availablePicks(c, level);
}

export function availableTalents(c: Character, level: number): Talent[] {
  const abilities = knownAbilityIds(c, level);
  const earlierTalents = knownTalentIds(c, level - 1);
  const pickedAnywhere = new Set<number>();
  for (const entry of c.levels) {
    for (const id of entry.talents) pickedAnywhere.add(id);
  }

  return DATA.talents.filter(
    (talent) =>
      talent.minLevel <= level &&
      (talent.classIds.length === 0 || talent.classIds.includes(c.classId)) &&
      talent.notClassId !== c.classId &&
      (talent.subId === null || talent.subId === c.subId) &&
      talent.requiresAbilityIds.every((id) => abilities.has(id)) &&
      talent.requiresTalentIds.every((id) => earlierTalents.has(id)) &&
      talent.excludesTalentIds.every((id) => !pickedAnywhere.has(id)) &&
      !pickedAtOtherLevel(c, level, 'talents', talent.id),
  );
}

function abilityName(id: number): string {
  return byId(DATA.abilities, id)?.name ?? 'Unknown';
}

function talentName(id: number): string {
  return byId(DATA.talents, id)?.name ?? 'Unknown';
}

function skillName(key: (typeof SKILL_KEYS)[number]): string {
  return DATA.skills.find((skill) => skill.key === key)?.name ?? key;
}

export function sanitize(c: Character): { character: Character; removed: Removal[] } {
  const key = classKeyOf(c);
  const levels: LevelPlan[] = c.levels.map((entry) => ({
    abilities: [],
    phrases: [],
    talents: [],
    skills: { ...entry.skills },
  }));
  const result: Character = { ...c, levels };
  const removed: Removal[] = [];

  for (let index = 0; index < c.levels.length; index += 1) {
    const level = index + 1;
    const source = c.levels[index];
    const target = levels[index];
    if (!source || !target) continue;
    const quota = key ? picksAt(key, level) : { abilities: 0, phrases: 0, talents: 0 };

    for (const id of source.abilities) {
      const allowed =
        target.abilities.length < quota.abilities &&
        availableAbilities(result, level).some((ability) => ability.id === id);
      if (allowed) target.abilities.push(id);
      else removed.push({ level, type: 'ability', name: abilityName(id) });
    }

    for (const id of source.phrases) {
      const allowed =
        target.phrases.length < quota.phrases &&
        availableByKind(result, level, 'phrase').some((ability) => ability.id === id);
      if (allowed) target.phrases.push(id);
      else removed.push({ level, type: 'phrase', name: abilityName(id) });
    }

    for (const id of source.talents) {
      const allowed =
        target.talents.length < quota.talents &&
        availableTalents(result, level).some((talent) => talent.id === id);
      if (allowed) target.talents.push(id);
      else removed.push({ level, type: 'talent', name: talentName(id) });
    }

    for (let skillIndex = SKILL_KEYS.length - 1; skillIndex >= 0; skillIndex -= 1) {
      const skill = SKILL_KEYS[skillIndex];
      if (!skill) continue;
      while (target.skills[skill] > 0 && skillPointsLeft(result, level) < 0) {
        target.skills[skill] -= 1;
        removed.push({ level, type: 'skill', name: skillName(skill) });
      }
    }
  }

  return { character: result, removed };
}
