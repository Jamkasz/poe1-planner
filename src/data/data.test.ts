import { DATA } from './index';
import abilityIdsJson from './ability-ids.json';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ICON_DIR = fileURLToPath(new URL('../../public/icons/', import.meta.url));

function expectUniqueIds(list: { id: number }[]): void {
  const ids = list.map((item) => item.id);
  expect(new Set(ids).size).toBe(ids.length);
}

const WIKI_MARKUP = /\[\[|\{\{|</;

function expectCleanLore(entries: { name: string; description: string }[]): void {
  for (const entry of entries) {
    expect(entry.name).toBeDefined();
    expect(entry.description.trim().length).toBeGreaterThan(0);
    expect(entry.description).not.toMatch(WIKI_MARKUP);
  }
}

describe('data ids', () => {
  test('ids are unique per table', () => {
    expectUniqueIds(DATA.races);
    expectUniqueIds(DATA.cultures);
    expectUniqueIds(DATA.backgrounds);
    expectUniqueIds(DATA.classes);
  });

  test('sub-option ids are unique within each class sub list', () => {
    for (const klass of DATA.classes) {
      if (klass.sub) expectUniqueIds(klass.sub.options);
    }
  });
});

describe('classes', () => {
  test('there are 11 classes with ids 1..11 in alphabetical name order', () => {
    expect(DATA.classes).toHaveLength(11);
    expect(DATA.classes.map((klass) => klass.id)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11]);
    const names = DATA.classes.map((klass) => klass.name);
    expect(names).toEqual([...names].sort((a, b) => a.localeCompare(b)));
  });

  test('every class skill bonus sums to 3', () => {
    for (const klass of DATA.classes) {
      const sum = Object.values(klass.skillBonus).reduce((total, value) => total + value, 0);
      expect(sum).toBe(3);
    }
  });

  test('sub-choice playable counts', () => {
    const playableCount = (key: string): number => {
      const klass = DATA.classes.find((candidate) => candidate.key === key);
      expect(klass).toBeDefined();
      expect(klass?.sub).not.toBeNull();
      return klass?.sub?.options.filter((option) => option.playable).length ?? 0;
    };
    expect(playableCount('paladin')).toBe(5);
    expect(playableCount('priest')).toBe(5);
    expect(playableCount('druid')).toBe(5);
    expect(playableCount('ranger')).toBe(6);
  });

  test('every class has a non-empty description with no wiki markup', () => {
    expectCleanLore(DATA.classes);
  });
});

describe('races and cultures', () => {
  test('there are 13 playable races', () => {
    expect(DATA.races.filter((race) => race.playable)).toHaveLength(13);
  });

  test('there are 7 playable cultures', () => {
    expect(DATA.cultures.filter((culture) => culture.playable)).toHaveLength(7);
  });

  test('every culture has a non-empty description', () => {
    for (const culture of DATA.cultures) {
      expect(culture.description.trim().length).toBeGreaterThan(0);
    }
  });
});

describe('backgrounds', () => {
  test('every culture backgroundId exists in backgrounds', () => {
    const backgroundIds = new Set(DATA.backgrounds.map((background) => background.id));
    for (const culture of DATA.cultures) {
      for (const id of culture.backgroundIds) {
        expect(backgroundIds.has(id)).toBe(true);
      }
    }
  });

  test('every playable culture has at least 7 backgrounds', () => {
    for (const culture of DATA.cultures.filter((candidate) => candidate.playable)) {
      expect(culture.backgroundIds.length).toBeGreaterThanOrEqual(7);
    }
  });

  test('every background skill bonus sums to 2', () => {
    for (const background of DATA.backgrounds) {
      const sum = Object.values(background.skillBonus).reduce((total, value) => total + value, 0);
      expect(sum).toBe(2);
    }
  });

  test('every background has a non-empty description with no wiki markup', () => {
    expectCleanLore(DATA.backgrounds);
  });
});

describe('culture and background emblems', () => {
  const hasFile = (icon: string): boolean => icon !== '' && existsSync(join(ICON_DIR, icon));

  test('every playable culture has an emblem file in public/icons', () => {
    for (const culture of DATA.cultures.filter((candidate) => candidate.playable)) {
      expect(culture.icon, culture.name).not.toBe('');
      expect(existsSync(join(ICON_DIR, culture.icon)), culture.icon).toBe(true);
    }
  });

  test('every culture and background icon points at a real file', () => {
    for (const entry of [...DATA.cultures, ...DATA.backgrounds]) {
      if (entry.icon === '') continue;
      expect(existsSync(join(ICON_DIR, entry.icon)), entry.icon).toBe(true);
    }
  });

  test('Midwife and Trapper have no emblem, because the wiki has none', () => {
    const blank = DATA.backgrounds.filter((background) => !hasFile(background.icon)).map((background) => background.name);
    expect(blank.sort()).toEqual(['Midwife', 'Trapper']);
    for (const background of DATA.backgrounds.filter((candidate) => hasFile(candidate.icon))) {
      expect(existsSync(join(ICON_DIR, background.icon)), background.icon).toBe(true);
    }
  });
});

function classIdOf(key: string): number {
  const klass = DATA.classes.find((candidate) => candidate.key === key);
  expect(klass).toBeDefined();
  return klass?.id ?? -1;
}

/** Plan, "Tier unlock level": wizard, cipher, druid and priest unlock tier t at 2t-1; chanter has its own table. */
function unlockLevel(classKey: string, tier: number): number {
  return classKey === 'chanter' ? ({ 1: 1, 2: 5, 3: 9, 4: 13, 5: 15 } as Record<number, number>)[tier] : 2 * tier - 1;
}

const pickable = (classKey: string, kind: string): number =>
  DATA.abilities.filter(
    (ability) => ability.learn === 'pick' && ability.classId === classIdOf(classKey) && ability.kind === kind,
  ).length;

const autoTiered = (classKey: string): number =>
  DATA.abilities.filter(
    (ability) =>
      ability.learn === 'auto' && ability.tier !== null && ability.classId === classIdOf(classKey),
  ).length;

describe('abilities', () => {
  test('pickable counts by class and kind match the wiki', () => {
    expect(pickable('wizard', 'spell')).toBe(83);
    expect(pickable('cipher', 'power')).toBe(35);
    expect(pickable('chanter', 'invocation')).toBe(25);
    expect(pickable('chanter', 'phrase')).toBe(19);
  });

  test('tiered auto counts match the wiki', () => {
    expect(autoTiered('druid')).toBe(53);
    // The plan expected 55; the wiki now lists 58 tiered Optional spells, the five deity-specific
    // "Symbol of X" spells at tier 8 included (checked on the wiki in Slice 3).
    expect(autoTiered('priest')).toBe(58);
  });

  test('every tiered ability has learnLevel equal to its tier unlock level', () => {
    for (const ability of DATA.abilities.filter((candidate) => candidate.tier !== null)) {
      const klass = DATA.classes.find((candidate) => candidate.id === ability.classId);
      expect(klass).toBeDefined();
      expect(ability.learnLevel).toBe(unlockLevel(klass?.key ?? '', ability.tier ?? 0));
    }
  });

  test('Carnage is an auto barbarian ability at level 1', () => {
    const carnage = DATA.abilities.find((ability) => ability.name === 'Carnage');
    expect(carnage).toMatchObject({ classId: classIdOf('barbarian'), learn: 'auto', learnLevel: 1 });
  });

  test('Arcane Assault is auto for wizard', () => {
    const assault = DATA.abilities.find((ability) => ability.name === 'Arcane Assault');
    expect(assault).toMatchObject({ classId: classIdOf('wizard'), learn: 'auto' });
  });
});

describe('talents', () => {
  test('Greater Lay on Hands requires the ability Lay on Hands', () => {
    const greater = DATA.talents.find((talent) => talent.name === 'Greater Lay on Hands');
    const layOnHands = DATA.abilities.find((ability) => ability.name === 'Lay on Hands');
    expect(layOnHands).toBeDefined();
    expect(greater?.requiresAbilityIds).toContain(layOnHands?.id);
  });

  test("Apprentice's Sneak Attack has notClassId 10", () => {
    const talent = DATA.talents.find((entry) => entry.name === "Apprentice's Sneak Attack");
    expect(talent?.notClassId).toBe(10);
  });

  test('Bond of Duty has subId 3', () => {
    const talent = DATA.talents.find((entry) => entry.name === 'Bond of Duty');
    expect(talent?.subId).toBe(3);
  });

  test('every deity Symbol spell is bound to its deity', () => {
    const priest = DATA.classes.find((klass) => klass.key === 'priest');
    const deities = new Map((priest?.sub?.options ?? []).map((option) => [option.name, option.id]));
    for (const deity of ['Berath', 'Eothas', 'Magran', 'Skaen', 'Wael']) {
      const symbol = DATA.abilities.find((ability) => ability.name === 'Symbol of ' + deity);
      expect(symbol, deity).toBeDefined();
      expect(symbol?.subId, deity).toBe(deities.get(deity));
    }
  });
});

describe('imported ability and talent data', () => {
  test('every requires/excludes id exists', () => {
    const abilityIds = new Set(DATA.abilities.map((ability) => ability.id));
    const talentIds = new Set(DATA.talents.map((talent) => talent.id));
    for (const talent of DATA.talents) {
      for (const id of talent.requiresAbilityIds) expect(abilityIds.has(id)).toBe(true);
      for (const id of talent.requiresTalentIds) expect(talentIds.has(id)).toBe(true);
      for (const id of talent.excludesTalentIds) expect(talentIds.has(id)).toBe(true);
    }
  });

  test('no effects or description string contains wiki markup', () => {
    // A plain less-than sign ("Endurance (< 10%)") is fine; an HTML tag or entity is not.
    const markup = /\[\[|\{\{|<\/?[a-z][^>]*>|&(?:lt|gt|amp|quot|nbsp);/i;
    for (const entry of [...DATA.abilities, ...DATA.talents]) {
      expect(entry.description).not.toMatch(markup);
      for (const line of entry.effects) expect(line).not.toMatch(markup);
    }
  });

  test('ability and talent ids are unique and registered', () => {
    expectUniqueIds(DATA.abilities);
    expectUniqueIds(DATA.talents);
    // Same id list the importer registers, so a removed or renumbered id shows up here.
    expect(DATA.abilities.map((entry) => entry.id).sort((a, b) => a - b)).toEqual(
      abilityIdsJson.abilities,
    );
    expect(DATA.talents.map((entry) => entry.id).sort((a, b) => a - b)).toEqual(abilityIdsJson.talents);
  });
});
