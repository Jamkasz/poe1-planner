import { expect, test } from 'vitest';
import { applyOverrides } from './overrides.mjs';

const classes = [
  { id: 4, key: 'druid', sub: { options: [{ id: 2, name: 'Bear' }] } },
  { id: 7, key: 'paladin', sub: { options: [{ id: 5, name: 'The Shieldbearers of St. Elcga' }] } },
  { id: 8, key: 'priest', sub: { options: [{ id: 1, name: 'Berath' }] } },
  { id: 9, key: 'ranger', sub: { options: [{ id: 2, name: 'Bear' }] } },
];

const entry = (name, extra = {}) => ({
  key: name,
  record: {
    name,
    subId: null,
    classIds: [],
    requiresAbilityIds: [],
    requiresTalentIds: [],
    excludesTalentIds: [],
    ...extra,
  },
});

const run = (overrides, { abilities = [], talents = [] } = {}) =>
  applyOverrides({ abilities, talents, overrides, classes });

test('a subName resolves against the record own class, and names resolve to ids', () => {
  const bear = entry('Bear Companion', { classId: 9 });
  const lay = entry('Lay on Hands', { classId: 7, id: 11 });
  const greater = entry('Greater Lay on Hands', { classIds: [7] });
  const { keptAbilities, keptTalents } = run(
    {
      abilities: {
        'Bear Companion': { subName: 'Bear' },
        'Lay on Hands': { subName: 'The Shieldbearers of St. Elcga' },
      },
      talents: { 'Greater Lay on Hands': { requiresAbilityNames: ['Lay on Hands'] } },
    },
    { abilities: [bear, lay], talents: [greater] },
  );
  // Same name for druid and ranger: only the record's own class may match.
  expect(keptAbilities.find((item) => item.record.name === 'Bear Companion').record.subId).toBe(2);
  expect(keptTalents[0].record.requiresAbilityIds).toEqual([11]);
});

test('an override for a name that was not imported is a hard error', () => {
  expect(() =>
    run({ abilities: { 'Bear Comapnion': { subName: 'Bear' } } }, { abilities: [entry('Bear Companion')] }),
  ).toThrow(/overrides: unresolved names: abilities "Bear Comapnion"/);
});

test('an unknown subName is a hard error', () => {
  expect(() =>
    run({ abilities: { 'Symbol of Berath': { subName: 'Berath' } } }, { abilities: [entry('Symbol of Berath', { classId: 8 })] }),
  ).not.toThrow();
  expect(() =>
    run({ abilities: { 'Symbol of Berath': { subName: 'Berat' } } }, { abilities: [entry('Symbol of Berath', { classId: 8 })] }),
  ).toThrow(/subName "Berat"/);
});

test('an unknown requirement name is a hard error', () => {
  expect(() =>
    run({ talents: { 'Greater Lay on Hands': { requiresAbilityNames: ['Lay on Hand'] } } }, { talents: [entry('Greater Lay on Hands')] }),
  ).toThrow(/requiresAbilityNames "Lay on Hand"/);
});

test('a hand requirement prefers the copy of the ability in the talent own class, even before ids', () => {
  const druidKnock = entry('Knock Down', { classId: 4, id: 186 });
  const fighterKnock = entry('Knock Down', { classId: 5, id: 185 });
  const bonus = entry('Bonus Knock Down', { classId: 5 });
  const { keptTalents } = run(
    { talents: { 'Bonus Knock Down': { requiresAbilityNames: ['Knock Down'] } } },
    { abilities: [druidKnock, fighterKnock], talents: [bonus] },
  );
  expect(keptTalents[0].record.requiresAbilityIds).toEqual([185]);
});
