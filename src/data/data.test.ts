import { DATA } from './index';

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
