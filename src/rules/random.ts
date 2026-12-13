import { DATA } from '../data';
import { ATTR_KEYS, SKILL_KEYS } from '../data/types';
import { canChangeAttr } from './attrs';
import { emptyLevel } from './build';
import type { Character, LevelPlan } from './build';
import { availableAbilities, availablePhrases, availableTalents } from './picks';
import { picksAt } from './progression';
import { canRaiseSkill } from './skills';

/** One entry of a list, chosen by `rng`; the list is never empty where this is called. */
function pick<T>(list: T[], rng: () => number): T {
  return list[Math.min(list.length - 1, Math.floor(rng() * list.length))]!;
}

/**
 * Fills the attributes until all 15 points are spent. A point goes to a random attribute that can
 * still take one, so the total is always legal and nothing is left over.
 */
function randomAttrs(base: Character, rng: () => number): Character['attrs'] {
  let attrs = { ...base.attrs };
  let work: Character = { ...base, attrs };
  for (;;) {
    const open = ATTR_KEYS.filter((key) => canChangeAttr(work, key, 1));
    if (open.length === 0) return attrs;
    const key = pick(open, rng);
    attrs = { ...attrs, [key]: attrs[key] + 1 };
    work = { ...base, attrs };
  }
}

/** Spends this level's skill points at random for as long as any skill can take another rank. */
function randomSkills(c: Character, level: number, rng: () => number): Character {
  let work = c;
  for (;;) {
    const open = SKILL_KEYS.filter((key) => canRaiseSkill(work, key, level));
    if (open.length === 0) return work;
    const key = pick(open, rng);
    work = {
      ...work,
      levels: work.levels.map((entry, index) =>
        index === level - 1 ? { ...entry, skills: { ...entry.skills, [key]: entry.skills[key] + 1 } } : entry,
      ),
    };
  }
}

/**
 * Levels 1 to 16 in order. Each pick is taken from the same available lists the page offers, so the
 * result is legal by construction; a level whose list is shorter than the quota simply takes what is
 * there. Skill points are spent after the picks, so a talent that depends on skills is never chosen
 * on a level where it was not yet offered.
 */
function randomLevels(c: Character, rng: () => number): Character {
  const klass = DATA.classes.find((item) => item.id === c.classId);
  if (!klass) return c;
  let work: Character = { ...c, levels: Array.from({ length: c.levels.length }, () => emptyLevel()) };

  for (let level = 1; level <= 16; level += 1) {
    const quota = picksAt(klass.key, level);
    const abilities = availableAbilities(work, level);
    const phrases = availablePhrases(work, level);
    const talents = availableTalents(work, level);

    // Every list is read once for this level, so a pick is never offered twice on the same level.
    const chosenAbilities: number[] = [];
    const openAbilities = [...abilities];
    for (let index = 0; index < quota.abilities && openAbilities.length > 0; index += 1) {
      const ability = pick(openAbilities, rng);
      openAbilities.splice(openAbilities.indexOf(ability), 1);
      chosenAbilities.push(ability.id);
    }
    const chosenPhrases: number[] = [];
    const openPhrases = [...phrases];
    for (let index = 0; index < quota.phrases && openPhrases.length > 0; index += 1) {
      const phrase = pick(openPhrases, rng);
      openPhrases.splice(openPhrases.indexOf(phrase), 1);
      chosenPhrases.push(phrase.id);
    }
    const chosenTalents: number[] = [];
    const openTalents = [...talents];
    for (let index = 0; index < quota.talents && openTalents.length > 0; index += 1) {
      const talent = pick(openTalents, rng);
      openTalents.splice(openTalents.indexOf(talent), 1);
      chosenTalents.push(talent.id);
    }

    const plan: LevelPlan = {
      abilities: chosenAbilities,
      phrases: chosenPhrases,
      talents: chosenTalents,
      skills: { ...emptyLevel().skills },
    };
    work = {
      ...work,
      levels: work.levels.map((entry, index) => (index === level - 1 ? plan : entry)),
    };
    work = randomSkills(work, level, rng);
  }
  return work;
}

/**
 * A complete, legal character filled at random from `rng`, which returns a number in [0, 1).
 * A custom character gets a new identity too, but never a new name: the dialog promises "The name
 * stays.", so `c.name` is carried through every branch untouched. A story companion keeps its
 * identity, its attributes and its fixed level 1; only levels 2 to 16 are planned, as for the Watcher.
 */
export function randomize(c: Character, rng: () => number): Character {
  let work = c;

  if (work.kind === 'custom') {
    const race = pick(DATA.races.filter((item) => item.playable), rng);    const culture = pick(DATA.cultures.filter((item) => item.playable), rng);
    const backgrounds = DATA.backgrounds.filter((item) => culture.backgroundIds.includes(item.id));
    const backgroundId = backgrounds.length > 0 ? pick(backgrounds, rng).id : work.backgroundId;
    const klass = pick(DATA.classes, rng);
    // A spirit form or a deity changes what is granted, so the random picker chooses one as a
    // player must; an order has its playable options too.
    const subs = klass.sub?.options.filter((option) => option.playable) ?? [];
    const chosenByPlayer = klass.key === 'druid' || klass.key === 'priest';
    const subId = subs.length > 0 ? pick(subs, rng).id : chosenByPlayer ? null : work.subId;

    work = {
      ...work,
      // Name is deliberately absent: whatever the player typed stays.
      raceId: race.id,
      cultureId: culture.id,
      backgroundId,
      classId: klass.id,
      subId,
      attrs: { mig: 10, con: 10, dex: 10, per: 10, int: 10, res: 10 },
    };
    work = { ...work, attrs: randomAttrs(work, rng) };
  }

  // A companion's fixed level 1 stays; a custom character starts its levels fresh anyway.
  if (work.kind === 'companion') {
    work = {
      ...work,
      levels: work.levels.map((entry, index) =>
        index === 0 ? entry : emptyLevel(),
      ),
    };
    // Level 1 keeps its fixed picks, but its skill points still may be spent from level 2 on; the
    // loop below starts at level 1, where no skill point exists, so the fixed rows are left whole.
  }

  return randomLevels(work, rng);
}
