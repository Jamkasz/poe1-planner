import { newBuild, newCharacter } from './build';
import type { Action, State } from './reducer';
import { initialState, reducer } from './reducer';

test('initial state shape', () => {
  const state = initialState();
  expect(state).toEqual({ build: newBuild(), level: 1, removed: [], fromLink: false });
});

test('every action acts on the active slot', () => {
  const base = initialState();
  const second = newCharacter('Second');
  const state: State = {
    ...base,
    build: {
      ...base.build,
      active: 1,
      slots: [base.build.slots[0], second, null, null, null, null],
    },
  };
  const next = reducer(state, { type: 'setName', name: 'Renamed' });
  expect(next.build.slots[0]).toBe(state.build.slots[0]);
  expect(next.build.slots[1]!.name).toBe('Renamed');
});

test('a refused changeAttr returns the same state object', () => {
  const base = initialState();
  const full: State = {
    ...base,
    build: {
      ...base.build,
      slots: [
        { ...base.build.slots[0]!, attrs: { mig: 18, con: 17, dex: 10, per: 10, int: 10, res: 10 } },
        null,
        null,
        null,
        null,
        null,
      ],
    },
  };
  expect(reducer(full, { type: 'changeAttr', key: 'dex', delta: 1 })).toBe(full);
});

test('every build-changing action clears fromLink', () => {
  const state: State = { ...initialState(), fromLink: true };
  const actions: Action[] = [
    { type: 'setName', name: 'X' },
    { type: 'setRace', raceId: 2 },
    { type: 'setCulture', cultureId: 6 },
    { type: 'setBackground', backgroundId: 4 },
    { type: 'setClass', classId: 7 },
    { type: 'setSub', subId: 1 },
    { type: 'changeAttr', key: 'mig', delta: 1 },
  ];
  for (const action of actions) {
    expect(reducer(state, action).fromLink).toBe(false);
  }
});

test('reducer never mutates the input state', () => {
  const state = initialState();
  const snapshot = structuredClone(state);
  reducer(state, { type: 'setName', name: 'Mutated?' });
  reducer(state, { type: 'changeAttr', key: 'mig', delta: 1 });
  reducer(state, { type: 'setCulture', cultureId: 6 });
  expect(state).toEqual(snapshot);
});

test('setName cuts to 32 characters', () => {
  const next = reducer(initialState(), { type: 'setName', name: 'a'.repeat(40) });
  expect(next.build.slots[0]!.name).toBe('a'.repeat(32));
});

test("setCulture resets an invalid background to the culture's first", () => {
  const next = reducer(initialState(), { type: 'setCulture', cultureId: 6 });
  expect(next.build.slots[0]!.cultureId).toBe(6);
  expect(next.build.slots[0]!.backgroundId).toBe(4);
});

test('setCulture keeps a background that the new culture includes', () => {
  const base = initialState();
  expect(base.build.slots[0]!.backgroundId).toBe(1);
  const next = reducer(base, { type: 'setCulture', cultureId: 7 });
  expect(next.build.slots[0]!.cultureId).toBe(7);
  expect(next.build.slots[0]!.backgroundId).toBe(1);
});

test('setName cuts to 32 code points without splitting emoji', () => {
  const next = reducer(initialState(), { type: 'setName', name: '🧙'.repeat(40) });
  expect(Array.from(next.build.slots[0]!.name)).toHaveLength(32);
  expect(next.build.slots[0]!.name).toBe('🧙'.repeat(32));
});

test('setClass sets subId to the first playable option or null', () => {
  const paladin = reducer(initialState(), { type: 'setClass', classId: 7 });
  expect(paladin.build.slots[0]!.classId).toBe(7);
  expect(paladin.build.slots[0]!.subId).toBe(1);
  const fighter = reducer(paladin, { type: 'setClass', classId: 5 });
  expect(fighter.build.slots[0]!.subId).toBeNull();
});

test('setRace, setBackground and setSub update the active character', () => {
  const base = initialState();
  const raced = reducer(base, { type: 'setRace', raceId: 4 });
  expect(raced.build.slots[0]!.raceId).toBe(4);

  const withBackground = reducer(raced, { type: 'setBackground', backgroundId: 7 });
  expect(withBackground.build.slots[0]!.backgroundId).toBe(7);

  const withSub = reducer(reducer(base, { type: 'setClass', classId: 7 }), { type: 'setSub', subId: 3 });
  expect(withSub.build.slots[0]!.subId).toBe(3);
});

test('selectLevel 17 is ignored', () => {
  const state = initialState();
  expect(reducer(state, { type: 'selectLevel', level: 17 })).toBe(state);
  expect(reducer(state, { type: 'selectLevel', level: 0 })).toBe(state);
});

test('changeSkill at level 1 returns the same state', () => {
  const state = initialState();
  expect(reducer(state, { type: 'changeSkill', key: 'lore', delta: 1 })).toBe(state);
});

test('changeSkill at level 2 adds a rank to levels[1]', () => {
  const state = reducer(initialState(), { type: 'selectLevel', level: 2 });
  const next = reducer(state, { type: 'changeSkill', key: 'lore', delta: 1 });
  expect(next.build.slots[0]!.levels[0]!.skills.lore).toBe(0);
  expect(next.build.slots[0]!.levels[1]!.skills.lore).toBe(1);
});

test('an allowed changeAttr updates the base attribute and clears fromLink', () => {
  const state: State = { ...initialState(), fromLink: true };
  const next = reducer(state, { type: 'changeAttr', key: 'mig', delta: 1 });
  expect(next.build.slots[0]!.attrs.mig).toBe(11);
  expect(next.fromLink).toBe(false);
});
