import { makeCompanion } from '../data';
import { attrBonus, attrEffectText, attrPointsLeft, attrTotal, canChangeAttr } from './attrs';
import { newCharacter } from './build';

const c = newCharacter();

test('fresh character has 15 points left', () => expect(attrPointsLeft(c)).toBe(15));

test('human in Aedyr gets +1 might and +2 resolve', () => {
  expect(attrBonus(c, 'mig')).toBe(1);
  expect(attrBonus(c, 'res')).toBe(2);
  expect(attrTotal(c, 'res')).toBe(12);
});

test('cannot go above 18 or below 3 base', () => {
  expect(canChangeAttr({ ...c, attrs: { ...c.attrs, mig: 18 } }, 'mig', 1)).toBe(false);
  expect(canChangeAttr({ ...c, attrs: { ...c.attrs, mig: 3 } }, 'mig', -1)).toBe(false);
});

test('cannot raise with no points left', () => {
  const full = { ...c, attrs: { mig: 18, con: 17, dex: 10, per: 10, int: 10, res: 10 } };
  expect(attrPointsLeft(full)).toBe(0);
  expect(canChangeAttr(full, 'dex', 1)).toBe(false);
  expect(canChangeAttr(full, 'dex', -1)).toBe(true);
});

test('effect text', () => {
  expect(attrEffectText('mig', 16)).toEqual(['+18% Damage and Healing']);
  expect(attrEffectText('per', 8)).toEqual(['-2 Accuracy', '-6 Interrupt']);
  expect(attrEffectText('int', 10)).toEqual(['+0% Area of Effect', '+0% Duration']);
});

test('companions cannot change attributes', () => {
  const aloth = makeCompanion(1);
  expect(canChangeAttr(aloth, 'mig', 1)).toBe(false);
  expect(canChangeAttr(aloth, 'mig', -1)).toBe(false);
});
