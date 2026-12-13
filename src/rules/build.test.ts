import { DATA, makeCompanion } from '../data';
import { emptyLevel, newBuild, newCharacter } from './build';

test('new build shape', () => {
  const b = newBuild();
  expect(b.slots).toHaveLength(6);
  expect(b.slots[0]!.levels).toHaveLength(16);
  expect(b.slots.slice(1)).toEqual([null, null, null, null, null]);
  expect(b.mode).toBe('single');
  // Slot numbers are what the player sees, so a fresh build starts on slot 1.
  expect(b.active).toBe(1);
});

test('emptyLevel returns fresh arrays and skill records', () => {
  const a = emptyLevel();
  const b = emptyLevel();
  expect(a).toEqual(b);
  expect(a).not.toBe(b);
  expect(a.abilities).not.toBe(b.abilities);
  expect(a.phrases).not.toBe(b.phrases);
  expect(a.talents).not.toBe(b.talents);
  expect(a.skills).not.toBe(b.skills);
  a.abilities.push(1);
  a.skills.lore = 3;
  expect(b.abilities).toEqual([]);
  expect(b.skills.lore).toBe(0);
});

test('newCharacter has the full default set', () => {
  const c = newCharacter();
  expect(c.name).toBe('Watcher');
  expect(c.raceId).toBe(1);
  expect(c.cultureId).toBe(1);
  expect(c.backgroundId).toBe(1);
  expect(c.classId).toBe(1);
  expect(c.subId).toBeNull();
  expect(c.attrs).toEqual({ mig: 10, con: 10, dex: 10, per: 10, int: 10, res: 10 });
  expect(c.levels).toHaveLength(16);
  expect(c.levels[0]).not.toBe(c.levels[1]);
  c.levels[0]!.skills.lore = 5;
  expect(c.levels[1]!.skills.lore).toBe(0);
});

test('companion 1 is Aloth, a wizard with 4 level-1 spells and kind companion', () => {
  const aloth = makeCompanion(1);
  expect(aloth.kind).toBe('companion');
  expect(aloth.companionId).toBe(1);
  expect(aloth.name).toBe('Aloth');
  expect(DATA.classes.find((klass) => klass.id === aloth.classId)?.key).toBe('wizard');
  expect(aloth.levels[0]!.abilities).toHaveLength(4);
});
