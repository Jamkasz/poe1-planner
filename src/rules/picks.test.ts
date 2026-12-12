import { test } from 'vitest';
import { expect } from 'vitest';
import { DATA, byName } from '../data';
import type { ClassKey, SkillKey } from '../data/types';
import { newCharacter } from './build';
import type { Character } from './build';
import {
  autoAbilities,
  availableAbilities,
  availableTalents,
  knownAbilityIds,
  knownTalentIds,
  sanitize,
} from './picks';

type LevelChange = {
  level: number;
  abilities?: number[];
  talents?: number[];
  skills?: Partial<Record<SkillKey, number>>;
};

function make(classKey: ClassKey, changes: LevelChange[] = [], subId: number | null = null): Character {
  const klass = DATA.classes.find((item) => item.key === classKey);
  if (!klass) throw new Error('class not found: ' + classKey);
  const base = newCharacter();
  const levels = base.levels.map((level) => ({
    ...level,
    abilities: [...level.abilities],
    phrases: [...level.phrases],
    talents: [...level.talents],
    skills: { ...level.skills },
  }));
  for (const change of changes) {
    const target = levels[change.level - 1];
    if (!target) throw new Error('bad level: ' + change.level);
    if (change.abilities) target.abilities = [...change.abilities];
    if (change.talents) target.talents = [...change.talents];
    if (change.skills) Object.assign(target.skills, change.skills);
  }
  return { ...base, classId: klass.id, subId, levels };
}

const frenzy = byName(DATA.abilities, 'Frenzy');
const carnage = byName(DATA.abilities, 'Carnage');
const layOnHands = byName(DATA.abilities, 'Lay on Hands');
const liberatingExhortation = byName(DATA.abilities, 'Liberating Exhortation');
const greaterLayOnHands = byName(DATA.talents, 'Greater Lay on Hands');
const apprenticeSneakAttack = byName(DATA.talents, "Apprentice's Sneak Attack");
const ancientMemory = byName(DATA.talents, 'Ancient Memory');
const belovedSpirits = byName(DATA.talents, 'Beloved Spirits');
const bondOfDuty = byName(DATA.talents, 'Bond of Duty');
const accurateCarnage = byName(DATA.talents, 'Accurate Carnage');

test('an ability picked at level 1 is not offered at level 3 but is still offered at level 1', () => {
  const c = make('barbarian', [{ level: 1, abilities: [frenzy.id] }]);

  expect(availableAbilities(c, 1).map((item) => item.id)).toContain(frenzy.id);
  expect(availableAbilities(c, 3).map((item) => item.id)).not.toContain(frenzy.id);
});

test('autoAbilities(barbarian, 1) contains Carnage', () => {
  expect(autoAbilities(make('barbarian'), 1).map((item) => item.id)).toContain(carnage.id);
});

test("talents: none at minLevel above the level; Apprentice's Sneak Attack offered to a fighter, not to a rogue", () => {
  expect(availableTalents(make('fighter'), 1)).toEqual([]);

  expect(availableTalents(make('fighter'), 2).map((item) => item.id)).toContain(
    apprenticeSneakAttack.id,
  );
  expect(availableTalents(make('rogue'), 2).map((item) => item.id)).not.toContain(
    apprenticeSneakAttack.id,
  );
});

test('Greater Lay on Hands is offered to a paladin at level 2 only if Lay on Hands was picked at level 1', () => {
  const without = make('paladin', [], 1);
  expect(availableTalents(without, 2).map((item) => item.id)).not.toContain(greaterLayOnHands.id);

  const withLayOnHands = make('paladin', [{ level: 1, abilities: [layOnHands.id] }], 1);
  expect(availableTalents(withLayOnHands, 2).map((item) => item.id)).toContain(
    greaterLayOnHands.id,
  );
});

test('Bond of Duty offered only to a paladin with subId 3', () => {
  const changes: LevelChange[] = [{ level: 5, abilities: [liberatingExhortation.id] }];

  const forTheOrder = make('paladin', changes, 3);
  expect(availableTalents(forTheOrder, 5).map((item) => item.id)).toContain(bondOfDuty.id);

  const otherOrder = make('paladin', changes, 1);
  expect(availableTalents(otherOrder, 5).map((item) => item.id)).not.toContain(bondOfDuty.id);
});

test('a talent with requiresTalentIds needs that talent at an earlier level, not the same level', () => {
  const earlier = make('chanter', [{ level: 2, talents: [ancientMemory.id] }]);
  expect(availableTalents(earlier, 4).map((item) => item.id)).toContain(belovedSpirits.id);

  const sameLevel = make('chanter', [{ level: 4, talents: [ancientMemory.id] }]);
  expect(availableTalents(sameLevel, 4).map((item) => item.id)).not.toContain(belovedSpirits.id);
});

test('sanitize: removing Lay on Hands from level 1 removes Greater Lay on Hands from level 2 and reports it', () => {
  const legal = make(
    'paladin',
    [
      { level: 1, abilities: [layOnHands.id] },
      { level: 2, talents: [greaterLayOnHands.id] },
    ],
    1,
  );
  const broken = {
    ...legal,
    levels: legal.levels.map((level, index) =>
      index === 0 ? { ...level, abilities: [] } : level,
    ),
  };

  const { character, removed } = sanitize(broken);

  expect(character.levels[1]?.talents).toEqual([]);
  expect(removed).toContainEqual({
    level: 2,
    type: 'talent',
    name: 'Greater Lay on Hands',
  });
});

test('sanitize: changing classId to another class removes every pick and reports each', () => {
  const barbarian = make('barbarian', [
    { level: 1, abilities: [frenzy.id] },
    { level: 2, talents: [accurateCarnage.id] },
  ]);

  const { character, removed } = sanitize({ ...barbarian, classId: 7 });

  expect(character.levels[0]?.abilities).toEqual([]);
  expect(character.levels[1]?.talents).toEqual([]);
  expect(removed).toContainEqual({ level: 1, type: 'ability', name: 'Frenzy' });
  expect(removed).toContainEqual({ level: 2, type: 'talent', name: 'Accurate Carnage' });
});

test('sanitize: a level with more picks than picksAt keeps only the first allowed', () => {
  const barbaricYell = byName(DATA.abilities, 'Barbaric Yell');
  const c = make('barbarian', [
    { level: 1, abilities: [barbaricYell.id, frenzy.id] },
  ]);

  const { character, removed } = sanitize(c);

  expect(character.levels[0]?.abilities).toEqual([barbaricYell.id]);
  expect(removed).toContainEqual({ level: 1, type: 'ability', name: 'Frenzy' });
});

test("sanitize: unknown ids (999999) are removed and reported with name 'Unknown'", () => {
  const c = make('barbarian', [{ level: 1, abilities: [999999] }]);

  const { character, removed } = sanitize(c);

  expect(character.levels[0]?.abilities).toEqual([]);
  expect(removed).toContainEqual({ level: 1, type: 'ability', name: 'Unknown' });
});

test('sanitize: overdrawn skills are lowered until points left is 0 or more', () => {
  const c = make('barbarian', [
    { level: 2, skills: { lore: 3, athletics: 1 } },
  ]);

  const { character, removed } = sanitize(c);
  const levelTwo = character.levels[1];

  expect(levelTwo?.skills.lore).toBe(2);
  expect(levelTwo?.skills.athletics).toBe(1);
  expect(removed).toContainEqual({ level: 2, type: 'skill', name: 'Lore' });
});

test('sanitize of a legal character returns it unchanged with removed = []', () => {
  const legal = make(
    'paladin',
    [
      { level: 1, abilities: [layOnHands.id] },
      { level: 2, talents: [greaterLayOnHands.id], skills: { lore: 1 } },
    ],
    1,
  );

  expect(sanitize(legal)).toEqual({ character: legal, removed: [] });
});

test('knownAbilityIds and knownTalentIds count only levels up to the given one', () => {
  const c = make('paladin', [
    { level: 1, abilities: [layOnHands.id] },
    { level: 3, abilities: [liberatingExhortation.id] },
    { level: 2, talents: [greaterLayOnHands.id] },
  ]);

  expect(knownAbilityIds(c, 2)).toContain(layOnHands.id);
  expect(knownAbilityIds(c, 2)).not.toContain(liberatingExhortation.id);
  expect(knownAbilityIds(c, 3)).toContain(liberatingExhortation.id);
  expect(knownTalentIds(c, 1)).toEqual(new Set());
  expect(knownTalentIds(c, 2)).toContain(greaterLayOnHands.id);
});

test('sanitize is idempotent: a second pass changes nothing and removes nothing', () => {
  const broken = make('barbarian', [
    { level: 1, abilities: [frenzy.id, 999999] },
    { level: 2, talents: [accurateCarnage.id], skills: { lore: 3, athletics: 1 } },
  ]);

  const once = sanitize(broken);
  const twice = sanitize(once.character);

  expect(twice.character).toEqual(once.character);
  expect(twice.removed).toEqual([]);
});
