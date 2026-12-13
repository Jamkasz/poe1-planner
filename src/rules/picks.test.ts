import { test } from 'vitest';
import { expect } from 'vitest';
import { DATA, byName, makeCompanion } from '../data';
import type { ClassKey, SkillKey } from '../data/types';
import { newCharacter } from './build';
import type { Character } from './build';
import {
  autoAbilities,
  availableAbilities,
  availablePhrases,
  availableTalents,
  grantedAbilities,
  grantedAtLevel,
  knownAbilityIds,
  knownTalentIds,
  sanitize,
} from './picks';
import { picksAt } from './progression';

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

test('an ability picked at level 1 is still offered at level 1 and no longer offered at level 3', () => {
  const c = make('barbarian', [{ level: 1, abilities: [frenzy.id] }]);

  expect(availableAbilities(c, 1).map((item) => item.id)).toContain(frenzy.id);
  expect(availableAbilities(c, 3).map((item) => item.id)).not.toContain(frenzy.id);
});

test('autoAbilities(barbarian, 1) contains Carnage', () => {
  expect(autoAbilities(make('barbarian'), 1).map((item) => item.id)).toContain(carnage.id);
});

test.each([
  ['wizard', 1, { abilities: 4, phrases: 0, talents: 0 }],
  ['wizard', 2, { abilities: 1, phrases: 0, talents: 1 }],
  ['wizard', 3, { abilities: 2, phrases: 0, talents: 0 }],
  ['cipher', 1, { abilities: 2, phrases: 0, talents: 0 }],
  ['cipher', 16, { abilities: 1, phrases: 0, talents: 1 }],
  ['chanter', 1, { abilities: 1, phrases: 2, talents: 0 }],
  ['chanter', 2, { abilities: 1, phrases: 0, talents: 1 }],
  ['chanter', 3, { abilities: 0, phrases: 1, talents: 0 }],
  ['druid', 3, { abilities: 0, phrases: 0, talents: 0 }],
] as const)('picksAt(%s, %i)', (k, l, want) => expect(picksAt(k, l)).toEqual(want));

test('wizard level 1 offers only tier 1 spells; level 3 adds tier 2', () => {
  const wizard = make('wizard');
  expect(new Set(availableAbilities(wizard, 1).map((item) => item.tier))).toEqual(new Set([1]));
  expect(new Set(availableAbilities(wizard, 3).map((item) => item.tier))).toEqual(new Set([1, 2]));
});

test('fighter is never offered phrases; chanter level 1 offers tier 1 phrases only', () => {
  expect(availablePhrases(make('fighter'), 1)).toEqual([]);
  const phrases = availablePhrases(make('chanter'), 1);
  expect(phrases.length).toBeGreaterThan(0);
  expect(new Set(phrases.map((item) => item.tier))).toEqual(new Set([1]));
  expect(new Set(phrases.map((item) => item.kind))).toEqual(new Set(['phrase']));
});

test('druid has no available abilities at any level; autoAbilities(druid, 3) contains all 9 tier-2 druid spells', () => {
  const druid = make('druid');
  // The Owner confirmed the level 1 pick: the first tier spells stay a pick, and nothing else is
  // ever offered because every higher tier is granted.
  expect(availableAbilities(druid, 1).filter((item) => item.tier === 2)).toEqual([]);
  // The rule is a pick rule, not a level rule: from level 2 the list can name only rows the
  // automatic mark owns, so no higher tier is ever on offer. The pick quota, not the list, is what
  // keeps the level 1 choice to level 1 (see picksAt(druid, 3) above).
  for (let level = 2; level <= 16; level += 1) {
    const offered = availableAbilities(druid, level);
    expect(offered.filter((item) => item.learn === 'pick'), `level ${level}`).toEqual([]);
    expect(offered.filter((item) => item.tier !== 1), `level ${level}`).toEqual([]);
  }
  expect(autoAbilities(druid, 3).filter((item) => item.kind === 'spell' && item.tier === 2).length).toBe(9);
});

test('sanitize drops a phrase picked twice and a third phrase at chanter level 1', () => {
  const trio = availablePhrases(make('chanter'), 1).slice(0, 3);
  const first = trio[0]!.id;
  const second = trio[1]!.id;
  const third = trio[2]!.id;
  const chanter = make('chanter');
  const doubled: Character = {
    ...chanter,
    levels: chanter.levels.map((entry, index) =>
      index === 0 ? { ...entry, phrases: [first, first, second, third] } : entry,
    ),
  };

  const { character } = sanitize(doubled);
  expect(character.levels[0]?.phrases).toEqual([first, second]);
});

const tierOneSpells = (classKey: ClassKey) => {
  const klass = DATA.classes.find((item) => item.key === classKey);
  return DATA.abilities.filter(
    (ability) => ability.classId === klass?.id && ability.tier === 1 && ability.kind === 'spell',
  );
};

test.each([
  ['druid', 10],
  ['priest', 9],
] as const)('a level 1 %s picks one first level spell; tiers 2 and up are automatic', (classKey, count) => {
  const c = make(classKey);
  const offered = availableAbilities(c, 1).map((item) => item.id).sort();
  const spells = tierOneSpells(classKey);
  const pickable = spells.filter((item) => item.learn === 'pick' || classKey === 'druid');
  expect(pickable, 'first level picks').toHaveLength(count);
  expect(offered).toEqual(pickable.map((item) => item.id).sort());
  // The first level spells are not granted: the druid's are a pick, the priest's come from
  // leveling, and Holy Radiance is the priest's own automatic ability.
  const granted = grantedAbilities(c, 1);
  expect(granted.filter((item) => item.tier === 1).map((item) => item.name)).toEqual(
    classKey === 'priest' ? ['Holy Radiance'] : [],
  );
  // Nothing is offered to pick beyond the first level spells at any level: tiers 2 and up are
  // granted, so a level 3 druid or priest has no ability pick of its own.
  expect(availableAbilities(c, 3).filter((item) => item.tier !== 1)).toEqual([]);
  expect(grantedAbilities(c, 3).filter((item) => item.tier === 2).length).toBeGreaterThan(0);
});

test('a druid first level spell is a pick that survives sanitize and is not granted', () => {
  const sunbeam = byName(DATA.abilities, 'Sunbeam');

  // The wiki marks the druid's first tier Optional like the rest; the rules let the druid pick one.
  expect(sunbeam).toMatchObject({ learn: 'auto', tier: 1 });
  expect(availableAbilities(make('druid'), 1).map((item) => item.id)).toContain(sunbeam.id);

  const picked = make('druid', [{ level: 1, abilities: [sunbeam.id] }]);
  expect(grantedAbilities(picked, 1)).toEqual([]);
  const { character, removed } = sanitize(picked);
  expect(removed).toEqual([]);
  expect(character.levels[0]?.abilities).toEqual([sunbeam.id]);
  // First level spells are a pick offered at level 1, so they are never part of a level's grants.
  expect(grantedAbilities(make('druid'), 3).filter((item) => item.tier === 1)).toEqual([]);
  // A pick survives changing form: the Wolf form has no first level spell of its own.
  const wolf = make('druid', [{ level: 1, abilities: [sunbeam.id] }], 5);
  expect(sanitize(wolf).removed).toEqual([]);
});

test('a level 1 grant is not shown again at level 2', () => {
  // A barbarian at level 2 has only Carnage, a lone level 1 grant, so Granted lists nothing.
  expect(grantedAtLevel(make('barbarian'), 1).map((item) => item.name)).toEqual(['Carnage']);
  expect(grantedAtLevel(make('barbarian'), 2)).toEqual([]);
});

test('a level 1 grant is not carried into later levels that add their own', () => {
  // The priest's Holy Radiance is automatic at level 1; level 3 brings tier 2 instead.
  const priest = make('priest', [], 1);
  expect(grantedAtLevel(priest, 1).map((item) => item.name)).toEqual(['Holy Radiance']);
  const three = grantedAtLevel(priest, 3).map((item) => item.name);
  expect(three).toContain('Divine Mark');
  expect(three).not.toContain('Holy Radiance');
});

test('the wolf Knock Down is a lone grant, so a druid level 2 lists nothing', () => {
  const druid = make('druid', [], 5);
  expect(grantedAtLevel(druid, 1).map((item) => item.name)).toEqual(['Knock Down']);
  expect(grantedAtLevel(druid, 2)).toEqual([]);
});

test('a whole tier arriving at 15 stays readable at 16, but a lone grant never carries', () => {
  const druid = make('druid');
  const fifteen = grantedAtLevel(druid, 15).map((item) => item.name);
  expect(fifteen).toContain('Fire Stag');
  // Level 13 added a tier of its own, so level 15 lists only its own tier, not that one.
  expect(fifteen).not.toContain('Call to the Primordials');
  // Level 16 adds nothing, so the whole tier 8 set from 15 is carried.
  expect(grantedAtLevel(druid, 16).map((item) => item.name)).toEqual(fifteen);
  // The carry needs a whole tier behind it: level 13's tier also stays readable at 14.
  expect(grantedAtLevel(druid, 14).map((item) => item.name)).toContain('Call to the Primordials');
});

test('a druid level 1 grants only the chosen form effects, never a Spiritshift row', () => {
  const granted = grantedAbilities(make('druid', [], 5), 1);
  expect(granted.map((item) => item.name)).toEqual(['Knock Down']);
  const free = grantedAbilities(make('druid'), 1);
  expect(free).toEqual([]);
});

test('each druid spirit form grants exactly its own effects and none of another form', () => {
  const expected = new Map<number, string[]>([
    [1, ['Druid Bear Terrifying Roar']],
    [2, ['Druid Boar Regeneration']],
    [3, ['Cat Flurry Attack']],
    [4, ['Druid Stag Carnage', 'Druid Stag Defenses']],
    [5, ['Knock Down']],
  ]);
  for (const [formId, names] of expected) {
    const granted = grantedAbilities(make('druid', [], formId), 1).map((item) => item.name);
    expect(granted, 'form ' + formId).toEqual(names);
  }

  const wolf = grantedAbilities(make('druid', [], 5), 1).map((item) => item.name);
  expect(wolf).not.toContain('Druid Bear Terrifying Roar');
  expect(wolf).not.toContain('Druid Boar Regeneration');
  const bear = grantedAbilities(make('druid', [], 1), 1).map((item) => item.name);
  expect(bear).not.toContain('Knock Down');
  expect(bear).not.toContain('Cat Flurry Attack');
});

test('druid and priest spells of tier 2 and up still show up once at 15', () => {
  for (const classKey of ['druid', 'priest'] as const) {
    const ids = grantedAbilities(make(classKey), 15)
      .filter((item) => item.learnLevel === 15)
      .map((item) => item.id);
    expect(new Set(ids).size, classKey).toBe(ids.length);
    expect(ids.length, classKey).toBeGreaterThan(0);
  }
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
    id: greaterLayOnHands.id,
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
  expect(removed).toContainEqual({ level: 1, type: 'ability', id: frenzy.id, name: 'Frenzy' });
  expect(removed).toContainEqual({ level: 2, type: 'talent', id: accurateCarnage.id, name: 'Accurate Carnage' });
});

test('sanitize: a level with more picks than picksAt keeps only the first allowed', () => {
  const barbaricYell = byName(DATA.abilities, 'Barbaric Yell');
  const c = make('barbarian', [
    { level: 1, abilities: [barbaricYell.id, frenzy.id] },
  ]);

  const { character, removed } = sanitize(c);

  expect(character.levels[0]?.abilities).toEqual([barbaricYell.id]);
  expect(removed).toContainEqual({ level: 1, type: 'ability', id: frenzy.id, name: 'Frenzy' });
});

test("sanitize: unknown ids (999999) are removed and reported with name 'Unknown'", () => {
  const c = make('barbarian', [{ level: 1, abilities: [999999] }]);

  const { character, removed } = sanitize(c);

  expect(character.levels[0]?.abilities).toEqual([]);
  expect(removed).toContainEqual({ level: 1, type: 'ability', id: 999999, name: 'Unknown' });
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

test("sanitize never changes a companion's level 1", () => {
  const aloth = makeCompanion(1);
  const checked = sanitize(aloth);
  expect(checked.character.levels[0]).toEqual(aloth.levels[0]);
  expect(checked.removed).toEqual([]);
});
