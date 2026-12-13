import { expect, test } from 'vitest';
import { DATA, makeCompanion } from '../data';
import { newCharacter } from './build';
import { attrPointsLeft } from './attrs';
import { sanitize } from './picks';
import { picksAt } from './progression';
import { randomize } from './random';

/** A tiny seeded generator, so a failing seed can be replayed exactly. */
function seeded(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state / 4294967296;
  };
}

const SEEDS = Array.from({ length: 50 }, (_, index) => index + 1);

test('50 seeds: sanitize removes nothing from a randomized character', () => {
  for (const seed of SEEDS) {
    const c = randomize(newCharacter(), seeded(seed));
    expect(sanitize(c).removed, `seed ${seed}`).toEqual([]);
  }
});

test('50 seeds: every attribute point is spent', () => {
  for (const seed of SEEDS) {
    const c = randomize(newCharacter(), seeded(seed));
    expect(attrPointsLeft(c), `seed ${seed}`).toBe(0);
  }
});

test('50 seeds: each level has exactly its picks whenever enough options were offered', () => {
  for (const seed of SEEDS) {
    const c = randomize(newCharacter(), seeded(seed));
    const klass = DATA.classes.find((item) => item.id === c.classId);
    expect(klass, `seed ${seed}`).toBeDefined();
    for (let level = 1; level <= 16; level += 1) {
      const quota = picksAt(klass!.key, level);
      const entry = c.levels[level - 1]!;
      // Level 1 abilities include the class's own fixed list, so only the skill and talent counts
      // are exact everywhere; abilities are checked from level 2 where the picker alone fills them.
      if (level > 1) expect(entry.abilities.length, `seed ${seed} level ${level} abilities`).toBe(quota.abilities);
      expect(entry.phrases.length, `seed ${seed} level ${level} phrases`).toBe(quota.phrases);
      expect(entry.talents.length, `seed ${seed} level ${level} talents`).toBe(quota.talents);
    }
  }
});

test('a companion keeps its name, class, attributes and level 1', () => {
  const eder = makeCompanion(2);
  const c = randomize(eder, seeded(7));
  expect(c.name).toBe(eder.name);
  expect(c.classId).toBe(eder.classId);
  expect(c.attrs).toEqual(eder.attrs);
  expect(c.levels[0]).toEqual(eder.levels[0]);
  expect(c.kind).toBe('companion');
});

test('a typed name is kept exactly, whatever the seed', () => {
  const named = { ...newCharacter(), name: 'Zofia the Bold' };
  for (const seed of SEEDS) {
    expect(randomize(named, seeded(seed)).name, `seed ${seed}`).toBe('Zofia the Bold');
  }
});
