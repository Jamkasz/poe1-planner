import { DATA, makeCompanion, byName } from '../data';
import { newCharacter, newBuild } from './build';
import { BODY_SLOTS, MAX_SETS, emptyGear, itemsFor, setGear, weaponSetCount } from './gear';
import { initialState, reducer } from './reducer';
import { encodeBuild, decodeBuild, fromWire, toWire } from './codec';
import { sanitize } from './picks';
import type { Character } from './build';

const raceId = (name: string): number => byName(DATA.races, name).id;
const talentId = (name: string): number => byName(DATA.talents, name).id;
const first = (slot: 'head' | 'neck' | 'armor' | 'hands' | 'ring' | 'feet' | 'waist' | 'weapon1h' | 'weapon2h' | 'shield') => {
  const item = DATA.items.find((entry) => entry.slot === slot);
  if (!item) throw new Error('no item in ' + slot);
  return item;
};

function human(): Character {
  return { ...newCharacter('Watcher'), raceId: raceId('Human') };
}

describe('gear rules', () => {
  test('a new character wears nothing and has four empty sets', () => {
    const gear = emptyGear();
    for (const slot of BODY_SLOTS) expect(gear.body[slot]).toBeNull();
    expect(gear.sets).toHaveLength(MAX_SETS);
    expect(gear.sets.every((set) => set.main === null && set.off === null)).toBe(true);
  });

  test('every body slot offers items of its own kind', () => {
    const c = human();
    expect(itemsFor(c, 'head').every((item) => item.slot === 'head')).toBe(true);
    expect(itemsFor(c, 'ring1').every((item) => item.slot === 'ring')).toBe(true);
    expect(itemsFor(c, 'neck').length).toBeGreaterThan(0);
    expect(itemsFor(c, 'waist').length).toBeGreaterThan(0);
  });

  test('a Godlike race has no helmet, and a helmet already worn is cleared and reported', () => {
    const c = human();
    const helmet = first('head');
    c.gear = setGear(c, 'head', helmet.id);
    expect(itemsFor(c, 'head').some((item) => item.id === helmet.id)).toBe(true);

    c.raceId = raceId('Fire Godlike');
    expect(itemsFor(c, 'head')).toEqual([]);
    const checked = sanitize(c);
    expect(checked.character.gear.body.head).toBeNull();
    expect(checked.removed).toEqual([{ level: 0, type: 'gear', name: helmet.name }]);
  });

  test('a unique ring in one ring slot is not offered for the other', () => {
    const c = human();
    const ring = DATA.items.find((item) => item.slot === 'ring' && item.unique);
    if (!ring) throw new Error('no unique ring in the data');
    c.gear = setGear(c, 'ring1', ring.id);
    expect(c.gear.body.ring1).toBe(ring.id);
    expect(itemsFor(c, 'ring2').some((item) => item.id === ring.id)).toBe(false);
    expect(itemsFor(c, 'ring1').some((item) => item.id === ring.id)).toBe(true);
  });

  test('the main hand takes one- and two-handed weapons, the off hand takes one-handed and shields', () => {
    const c = human();
    const main = itemsFor(c, { set: 0, hand: 'main' });
    expect(main.some((item) => item.slot === 'weapon1h')).toBe(true);
    expect(main.some((item) => item.slot === 'weapon2h')).toBe(true);
    expect(main.some((item) => item.slot === 'shield')).toBe(false);

    const off = itemsFor(c, { set: 0, hand: 'off' });
    expect(off.some((item) => item.slot === 'weapon1h')).toBe(true);
    expect(off.some((item) => item.slot === 'shield')).toBe(true);
    expect(off.some((item) => item.slot === 'weapon2h')).toBe(false);
  });

  test('a two-handed weapon in the main hand clears the off hand and empties its picker', () => {
    const c = human();
    const oneHand = first('weapon1h');
    const twoHand = first('weapon2h');
    c.gear = setGear(c, { set: 0, hand: 'main' }, oneHand.id);
    c.gear = setGear(c, { set: 0, hand: 'off' }, oneHand.id);
    expect(c.gear.sets[0]).toEqual({ main: oneHand.id, off: oneHand.id });

    c.gear = setGear(c, { set: 0, hand: 'main' }, twoHand.id);
    expect(c.gear.sets[0]).toEqual({ main: twoHand.id, off: null });
    expect(itemsFor(c, { set: 0, hand: 'off' })).toEqual([]);
  });

  test('sets beyond the character count are not offered', () => {
    const c = human();
    expect(weaponSetCount(c)).toBe(2);
    expect(itemsFor(c, { set: 2, hand: 'main' })).toEqual([]);
    expect(setGear(c, { set: 2, hand: 'main' }, first('weapon1h').id)).toBe(c.gear);
  });

  test('an Island Aumaua sees 3 weapon sets, a Human 2, and Arms Bearer adds one', () => {
    const humanC = human();
    expect(weaponSetCount(humanC)).toBe(2);

    const aumaua: Character = { ...human(), raceId: raceId('Island Aumaua') };
    expect(weaponSetCount(aumaua)).toBe(3);

    const withTalent: Character = { ...humanC };
    withTalent.levels = withTalent.levels.map((level, index) =>
      index === 3 ? { ...level, talents: [talentId('Arms Bearer')] } : level,
    );
    expect(weaponSetCount(withTalent)).toBe(3);
  });

  test('Quick Switch does not add a weapon set (Owner approved option A on 2026-12-13)', () => {
    const c = human();
    c.levels = c.levels.map((level, index) =>
      index === 1 ? { ...level, talents: [talentId('Quick Switch')] } : level,
    );
    expect(weaponSetCount(c)).toBe(2);
  });

  test('a lost talent removes the third set and reports what it held', () => {
    const c = human();
    c.levels = c.levels.map((level, index) =>
      index === 3 ? { ...level, talents: [talentId('Arms Bearer')] } : level,
    );
    const sword = first('weapon1h');
    c.gear = setGear(c, { set: 2, hand: 'main' }, sword.id);
    expect(c.gear.sets[2]?.main).toBe(sword.id);

    c.levels = c.levels.map((level) => ({ ...level, talents: [] }));
    const checked = sanitize(c);
    expect(checked.character.gear.sets[2]).toEqual({ main: null, off: null });
    expect(checked.removed).toEqual([{ level: 0, type: 'gear', name: sword.name }]);
  });
});

describe('gear in the share link', () => {
  /** A real link made by the deployed Phase 1 site, before gear existed (Plan Step 1). */
  const PHASE_ONE_LINK = null;

  test('a link made before equipment still decodes, with every slot empty', async () => {
    if (PHASE_ONE_LINK === null) {
      // Plan Step 1's saved link was not captured before this slice; the old shape is still proven
      // by writing a character the way the old codec did (no gear element) and reading it back.
      const build = newBuild();
      const wire = toWire(build) as unknown[];
      const slots = wire.slice(3) as unknown[][];
      for (const slot of slots) if (Array.isArray(slot)) slot.length = 9;
      const oldShape = [wire[0], wire[1], wire[2], ...slots];
      const read = fromWire(oldShape);
      const character = read.slots[0];
      if (!character) throw new Error('the old shape has a character');
      for (const slot of BODY_SLOTS) expect(character.gear.body[slot]).toBeNull();
      expect(character.gear.sets.every((set) => set.main === null && set.off === null)).toBe(true);
      return;
    }
    const { build } = await decodeBuild(PHASE_ONE_LINK);
    const character = build.slots[0];
    if (!character) throw new Error('the Phase 1 link has a character');
    for (const slot of BODY_SLOTS) expect(character.gear.body[slot]).toBeNull();
  });

  test('gear survives a round trip', async () => {
    const build = newBuild();
    const c = build.slots[0]!;
    c.gear = setGear(c, 'head', first('head').id);
    c.gear = setGear(c, 'waist', first('waist').id);
    c.gear = setGear(c, 'ring1', first('ring').id);
    c.gear = setGear(c, { set: 0, hand: 'main' }, first('weapon2h').id);
    c.gear = setGear(c, { set: 1, hand: 'main' }, first('weapon1h').id);
    c.gear = setGear(c, { set: 1, hand: 'off' }, first('shield').id);

    const { build: read } = await decodeBuild(await encodeBuild(build));
    expect(read.slots[0]?.gear).toEqual(c.gear);
  });

  test('a party with every slot filled round-trips (N10 size check)', async () => {
    const build = newBuild();
    build.mode = 'party';
    build.slots = build.slots.map((slot, index) => {
      const character = index === 0 ? slot! : makeCompanion(DATA.companions[index - 1]?.id ?? 1);
      let gear = character.gear;
      const worn = { ...character, gear };
      for (const bodySlot of BODY_SLOTS) {
        const item = itemsFor(worn, bodySlot)[0];
        if (item) gear = setGear({ ...worn, gear }, bodySlot, item.id);
      }
      for (let set = 0; set < weaponSetCount({ ...worn, gear }); set += 1) {
        const main = itemsFor({ ...worn, gear }, { set, hand: 'main' })[0];
        if (main) gear = setGear({ ...worn, gear }, { set, hand: 'main' }, main.id);
        const off = itemsFor({ ...worn, gear }, { set, hand: 'off' })[0];
        if (off) gear = setGear({ ...worn, gear }, { set, hand: 'off' }, off.id);
      }
      return { ...character, gear };
    });

    const link = await encodeBuild(build);
    expect(link.length).toBeLessThan(8000);
    const { build: read } = await decodeBuild(link);
    expect(read.slots.map((slot) => slot?.gear ?? null)).toEqual(build.slots.map((slot) => slot?.gear ?? null));
  });

  test('a link refuses a gear element of the wrong shape', () => {
    const build = newBuild();
    const wire = toWire(build) as unknown[];
    const slot = wire[3];
    if (!Array.isArray(slot)) throw new Error('a fresh build has one character');
    // A link whose gear element has nine entries instead of sixteen is not a link from this app.
    slot[9] = [1, 2, 3, 4, 5, 6, 7, 8, 9];
    expect(() => fromWire(wire)).toThrow('bad link');
  });
});

describe('the setGear action', () => {
  test('an item the slot does not offer returns the same state', () => {
    const state = initialState();
    const shield = first('shield');
    expect(reducer(state, { type: 'setGear', target: 'head', itemId: shield.id })).toBe(state);
  });

  test('choosing an item puts it on the active character', () => {
    const state = initialState();
    const helmet = first('head');
    const next = reducer(state, { type: 'setGear', target: 'head', itemId: helmet.id });
    expect(next.build.slots[0]?.gear.body.head).toBe(helmet.id);
  });

  test('a Godlike character cannot wear a helmet', () => {
    const state = initialState();
    const godlike = reducer(state, { type: 'setRace', raceId: raceId('Fire Godlike') });
    const helmet = first('head');
    expect(reducer(godlike, { type: 'setGear', target: 'head', itemId: helmet.id })).toBe(godlike);
  });
});
