import { DATA, byId } from '../data';
import { SKILL_KEYS } from '../data/types';
import type { Ability, AbilityKind, ClassKey, Talent } from '../data/types';
import type { Build, Character, LevelPlan, Removal } from './build';
import { BODY_SLOTS, MAX_SETS, itemsFor, setGear } from './gear';
import type { Gear } from './gear';
import { picksAt } from './progression';
import { skillPointsLeft } from './skills';

function classKeyOf(c: Character): ClassKey | null {
  return DATA.classes.find((item) => item.id === c.classId)?.key ?? null;
}

/** A druid picks one first level spell at character creation; the wiki marks the tier Optional. */
function druidFirstSpell(c: Character, ability: Ability): boolean {
  if (ability.kind !== 'spell' || ability.tier !== 1) return false;
  return DATA.classes.find((item) => item.id === c.classId)?.key === 'druid';
}

function pickedAtOtherLevel(
  c: Character,
  level: number,
  field: 'abilities' | 'phrases' | 'talents',
  id: number,
): boolean {
  // A spell or phrase the player picked on this level stays in its own list, marked picked, so only
  // a pick made on a different level takes the row away.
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
 * What the Granted section lists at a level: automatic abilities only. It shows the level's own
 * grants; a level that adds none shows the previous level's tier only when that tier arrived as a
 * whole set of grants (two or more, as the druid's and priest's spell tiers do). A lone earlier
 * ability is never repeated, so a level 1 grant such as Carnage stays at level 1. A pick never
 * moves here; it stays highlighted in its own list.
 */
export function grantedAtLevel(c: Character, level: number): Ability[] {
  const shown = grantedAbilities(c, level);
  const current = shown.filter((ability) => ability.learnLevel === level);
  if (current.length > 0 || level <= 1) return current;
  // Druids and priests gain a whole tier at once. Only a bare level that followed a whole tier
  // (more than one grant, as at 15) keeps that tier readable for one more level; a lone level 1
  // ability such as the barbarian's Carnage is never repeated.
  const earlier = shown.filter((ability) => ability.learnLevel === level - 1);
  if (earlier.length < 2) return [];
  return earlier;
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

/** Phrases are a chanter's own second list; no other class is ever offered one. */
export function availablePhrases(c: Character, level: number): Ability[] {
  return availableByKind(c, level, 'phrase');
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
  // A story companion's level 1 is the data file's fixed set, so the check leaves it whole.
  const fixedLevel1 = c.kind === 'companion' && c.companionId !== null;
  const levels: LevelPlan[] = c.levels.map((entry, index) => ({
    abilities: fixedLevel1 && index === 0 ? [...entry.abilities] : [],
    phrases: fixedLevel1 && index === 0 ? [...entry.phrases] : [],
    talents: fixedLevel1 && index === 0 ? [...entry.talents] : [],
    skills: { ...entry.skills },
  }));
  const result: Character = { ...c, levels };
  const removed: Removal[] = [];

  for (let index = 0; index < c.levels.length; index += 1) {
    const level = index + 1;
    const source = c.levels[index];
    const target = levels[index];
    if (!source || !target) continue;
    if (fixedLevel1 && level === 1) continue;
    const quota = key ? picksAt(key, level) : { abilities: 0, phrases: 0, talents: 0 };

    for (const id of source.abilities) {
      const allowed =
        target.abilities.length < quota.abilities &&
        availableAbilities(result, level).some((ability) => ability.id === id);
      if (allowed) target.abilities.push(id);
      else removed.push({ level, type: 'ability', id, name: abilityName(id) });
    }

    for (const id of source.phrases) {
      const allowed =
        !target.phrases.includes(id) &&
        target.phrases.length < quota.phrases &&
        availableByKind(result, level, 'phrase').some((ability) => ability.id === id);
      if (allowed) target.phrases.push(id);
      else removed.push({ level, type: 'phrase', id, name: abilityName(id) });
    }

    for (const id of source.talents) {
      const allowed =
        target.talents.length < quota.talents &&
        availableTalents(result, level).some((talent) => talent.id === id);
      if (allowed) target.talents.push(id);
      else removed.push({ level, type: 'talent', id, name: talentName(id) });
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

  // Gear is checked last: everything above can change what a character is allowed to wear (a new
  // race removes the helmet, a lost talent removes a weapon set). Every removal reports level 0.
  const gear = sanitizeGear(result);
  result.gear = gear.gear;
  removed.push(...gear.removed);

  return { character: result, removed };
}

/** Clears any worn item the character may no longer take, one slot at a time, in a fixed order. */
function sanitizeGear(c: Character): { gear: Gear; removed: Removal[] } {
  const removed: Removal[] = [];
  let gear = c.gear;
  for (const slot of BODY_SLOTS) {
    const id = gear.body[slot];
    if (id === null) continue;
    const item = DATA.items.find((entry) => entry.id === id);
    if (item && itemsFor({ ...c, gear }, slot).some((entry) => entry.id === id)) continue;
    gear = setGear({ ...c, gear }, slot, null);
    removed.push({ level: 0, type: 'gear', name: item?.name ?? String(id) });
  }
  for (let index = 0; index < MAX_SETS; index += 1) {
    for (const hand of ['main', 'off'] as const) {
      const id = gear.sets[index]?.[hand] ?? null;
      if (id === null) continue;
      const item = DATA.items.find((entry) => entry.id === id);
      if (item && itemsFor({ ...c, gear }, { set: index, hand }).some((entry) => entry.id === id)) continue;
      gear = setGear({ ...c, gear }, { set: index, hand }, null);
      removed.push({ level: 0, type: 'gear', name: item?.name ?? String(id) });
    }
  }
  return { gear, removed };
}
/** A pick that had to be re-laid out: its level and kind, the finished sheet's level, and the row. */
export interface MovedPick {
  level: number;
  type: 'ability' | 'phrase' | 'talent';
  id: number;
  /** The level whose page shows the row now, or null when it is one of the class's grants. */
  shownAt: number | null;
}

/**
 * The picks a link had to have re-laid out, read from the link's own build before it is checked.
 * A pick is moved when the link puts it somewhere the rules refuse it, yet the checked sheet keeps
 * it: in a level list, or among the class's grants. A pick dropped completely is not moved; the
 * removed notice already names it.
 *
 * It reports what the rules changed in the link, not what any player saw before copying: the same
 * link is rearranged the same way for everyone.
 */
export function reduceReload(link: Build, checked: Build): MovedPick[] {
  const moved: MovedPick[] = [];
  const lists = ['abilities', 'phrases', 'talents'] as const;
  link.slots.forEach((slot, index) => {
    const after = checked.slots[index];
    if (!slot || !after) return;
    const checkedOnce = sanitize(slot);
    // The class's own grants, by id, with the level each one first arrives at.
    const grantsAt = new Map<number, number>();
    for (let level = 1; level <= 16; level += 1) {
      for (const ability of grantedAbilities(checkedOnce.character, level)) {
        if (ability.learnLevel === level && !grantsAt.has(ability.id)) grantsAt.set(ability.id, level);
      }
    }
    for (const list of lists) {
      const type = list === 'phrases' ? 'phrase' : list === 'talents' ? 'talent' : 'ability';
      const sentIn = new Map<number, number>();
      slot.levels.forEach((entry, position) => {
        for (const id of entry[list]) if (!sentIn.has(id)) sentIn.set(id, position + 1);
      });
      for (const [id, level] of sentIn) {
        const position = after.levels.findIndex((entry) => entry[list].includes(id));
        const shownAt = position === -1 ? null : position + 1;
        const keepable = checkedOnce.character.levels.some((entry) => entry[list].includes(id));
        if (shownAt === level && keepable) continue;
        if (shownAt !== null) {
          moved.push({ level, type, id, shownAt });
          continue;
        }
        // A class grant sent as a pick: the same pick, shown among the grants.
        const grantLevel = grantsAt.get(id);
        if (grantLevel !== undefined) moved.push({ level, type, id, shownAt: grantLevel });
      }
    }
  });
  return moved;
}
