import { describe, expect, test } from 'vitest';
import { newCharacter } from './build';
import { hasChoices } from './choices';

describe('hasChoices', () => {
  test('a fresh custom character has nothing to lose', () => {
    expect(hasChoices(newCharacter())).toBe(false);
  });

  test('a typed name is not a choice', () => {
    expect(hasChoices(newCharacter('Aloth the Second'))).toBe(false);
  });

  test('a changed class, race, culture or background is a choice', () => {
    const base = newCharacter();
    expect(hasChoices({ ...base, classId: 2 })).toBe(true);
    expect(hasChoices({ ...base, raceId: 2 })).toBe(true);
    expect(hasChoices({ ...base, cultureId: 2 })).toBe(true);
    expect(hasChoices({ ...base, backgroundId: 2 })).toBe(true);
  });

  test('any spent attribute point is a choice', () => {
    const base = newCharacter();
    expect(hasChoices({ ...base, attrs: { ...base.attrs, mig: 11 } })).toBe(true);
  });

  test('a pick at any level is a choice', () => {
    const base = newCharacter();
    const withAbility = base.levels.map((level, index) =>
      index === 4 ? { ...level, abilities: [1] } : level,
    );
    expect(hasChoices({ ...base, levels: withAbility })).toBe(true);
  });

  test('an ability, phrase or talent pick counts the same at any level', () => {
    const base = newCharacter();
    for (const field of ['phrases', 'talents'] as const) {
      const levels = base.levels.map((level, index) => (index === 9 ? { ...level, [field]: [1] } : level));
      expect(hasChoices({ ...base, levels })).toBe(true);
    }
  });

  test('any raised skill is a choice', () => {
    const base = newCharacter();
    const levels = base.levels.map((level, index) =>
      index === 1 ? { ...level, skills: { ...level.skills, lore: 1 } } : level,
    );
    expect(hasChoices({ ...base, levels })).toBe(true);
  });
});
