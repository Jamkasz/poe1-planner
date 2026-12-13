import { DATA, byName, makeCompanion } from '../data';
import { newBuild, newCharacter } from './build';
import type { Build, Character } from './build';
import type { Action, State } from './reducer';
import { initialState, reducer } from './reducer';
import { availableTalents } from './picks';

const frenzyId = byName(DATA.abilities, 'Frenzy').id;
const barbaricYellId = byName(DATA.abilities, 'Barbaric Yell').id;
const layOnHandsId = byName(DATA.abilities, 'Lay on Hands').id;
const greaterLayOnHandsId = byName(DATA.talents, 'Greater Lay on Hands').id;

test('initial state shape', () => {
  const state = initialState();
  // No build has been loaded yet, so nothing may be saved over the player's own build.
  expect(state).toEqual({
    build: newBuild(),
    level: 1,
    removed: [],
    fromLink: false,
    loadedWith: null,
    moved: [],
    noticeDone: false,
  });
});

test('every action acts on the active slot', () => {
  const base = initialState();
  const second = newCharacter('Second');
  const state: State = {
    ...base,
    build: {
      ...base.build,
      active: 2,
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

test('togglePick phrase adds to levels[0].phrases for a chanter and is refused for a fighter', () => {
  const chanterId = DATA.classes.find((item) => item.key === 'chanter')!.id;
  const fighterId = DATA.classes.find((item) => item.key === 'fighter')!.id;
  const phraseId = byName(DATA.abilities, 'Dull the Edge, Blunt the Point').id;
  const phrase: Action = { type: 'togglePick', pick: 'phrase', id: phraseId };

  const chanter = reducer(reducer(initialState(), { type: 'setClass', classId: chanterId }), phrase);
  expect(chanter.build.slots[0]?.levels[0]?.phrases).toEqual([phraseId]);

  const unpicked = reducer(chanter, phrase);
  expect(unpicked.build.slots[0]?.levels[0]?.phrases).toEqual([]);

  const fighter = reducer(reducer(initialState(), { type: 'setClass', classId: fighterId }), phrase);
  expect(fighter.build.slots[0]?.levels[0]?.phrases).toEqual([]);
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

test('a class whose order or form is a real choice starts with none chosen', () => {
  const druid = reducer(initialState(), { type: 'setClass', classId: 4 });
  expect(druid.build.slots[0]!.classId).toBe(4);
  expect(druid.build.slots[0]!.subId).toBeNull();
  // The paladin's Order picks nothing by itself, so its first playable order stays the default.
  const paladin = reducer(druid, { type: 'setClass', classId: 7 });
  expect(paladin.build.slots[0]!.subId).toBe(1);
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

test('togglePick adds then removes', () => {
  const added = reducer(initialState(), { type: 'togglePick', pick: 'ability', id: frenzyId });
  expect(added.build.slots[0]!.levels[0]!.abilities).toEqual([frenzyId]);

  const removedAgain = reducer(added, { type: 'togglePick', pick: 'ability', id: frenzyId });
  expect(removedAgain.build.slots[0]!.levels[0]!.abilities).toEqual([]);
});

test('togglePick beyond picksAt returns the same state', () => {
  const state = reducer(initialState(), { type: 'togglePick', pick: 'ability', id: barbaricYellId });
  expect(reducer(state, { type: 'togglePick', pick: 'ability', id: frenzyId })).toBe(state);
});

test('picking Lay on Hands at 1 and Greater Lay on Hands at 2 then unpicking Lay on Hands leaves removed with one entry', () => {
  let state = reducer(initialState(), { type: 'setClass', classId: 7 });
  state = reducer(state, { type: 'togglePick', pick: 'ability', id: layOnHandsId });
  state = reducer(state, { type: 'selectLevel', level: 2 });
  state = reducer(state, { type: 'togglePick', pick: 'talent', id: greaterLayOnHandsId });

  expect(state.build.slots[0]!.levels[1]!.talents).toEqual([greaterLayOnHandsId]);

  state = reducer(state, { type: 'selectLevel', level: 1 });
  state = reducer(state, { type: 'togglePick', pick: 'ability', id: layOnHandsId });

  expect(state.build.slots[0]!.levels[1]!.talents).toEqual([]);
  // The id travels with the entry so a link notice can tell which row changed; the words do not.
  expect(state.removed).toEqual([
    { level: 2, type: 'talent', id: greaterLayOnHandsId, name: 'Greater Lay on Hands' },
  ]);
});

test('dismissRemoved empties removed and marks the notice read', () => {
  const state: State = {
    ...initialState(),
    removed: [{ level: 1, type: 'ability', name: 'Frenzy' }],
  };

  const next = reducer(state, { type: 'dismissRemoved' });
  expect(next.removed).toEqual([]);
  expect(next.noticeDone).toBe(true);
});

test('an edit that removes nothing leaves a read notice read', () => {
  const state: State = { ...initialState(), noticeDone: true };

  expect(reducer(state, { type: 'selectLevel', level: 2 }).noticeDone).toBe(true);
});

test('setClass removes all picks', () => {
  const picked = reducer(initialState(), { type: 'togglePick', pick: 'ability', id: frenzyId });
  const next = reducer(picked, { type: 'setClass', classId: 7 });

  expect(next.build.slots[0]!.levels[0]!.abilities).toEqual([]);
  expect(next.removed).toContainEqual({ level: 1, type: 'ability', id: frenzyId, name: 'Frenzy' });
});

test('setNotes cuts the note to 500 characters', () => {
  const next = reducer(initialState(), { type: 'setNotes', notes: 'n'.repeat(600) });

  expect(next.build.notes).toHaveLength(500);
  expect(next.build.notes).toBe('n'.repeat(500));
});

test('setNotes changes nothing else on the build', () => {
  const before = initialState();
  const next = reducer(before, { type: 'setNotes', notes: 'keep me' });

  expect(next.build.notes).toBe('keep me');
  expect(next.build.active).toBe(before.build.active);
  expect(next.build.slots).toBe(before.build.slots);
  expect(next.level).toBe(before.level);
});

test('load with fromLink true then any edit sets fromLink false', () => {
  const base = initialState();
  const loaded: Build = {
    ...newBuild(),
    notes: 'from the link',
    slots: [{ ...newBuild().slots[0]!, classId: byName(DATA.classes, 'Barbarian').id }, null, null, null, null, null],
  };
  const state = reducer(base, { type: 'load', build: loaded, fromLink: true });

  expect(state.build).toEqual(loaded);
  expect(state.level).toBe(1);
  expect(state.removed).toEqual([]);
  expect(state.fromLink).toBe(true);

  for (const action of [
    { type: 'setName', name: 'Edited' },
    { type: 'changeAttr', key: 'mig', delta: 1 },
    { type: 'setNotes', notes: 'edited notes' },
  ] as Action[]) {
    expect(reducer(state, action).fromLink).toBe(false);
  }
});

test('load with fromLink false keeps the build and reports no removal', () => {
  const base = initialState();
  const saved = newBuild();
  const state = reducer(base, { type: 'load', build: saved, fromLink: false });
  expect(state.build).toEqual(saved);
  expect(state.fromLink).toBe(false);
});

test('resetCharacter keeps the name and restores 15 attribute points', () => {
  const base = initialState();
  const picked = reducer(base, { type: 'setName', name: 'Keeper' });
  const raised = reducer(picked, { type: 'changeAttr', key: 'mig', delta: 1 });
  const reset = reducer(raised, { type: 'resetCharacter' });

  const character = reset.build.slots[0]!;
  expect(character.name).toBe('Keeper');
  expect(character.attrs).toEqual({ mig: 10, con: 10, dex: 10, per: 10, int: 10, res: 10 });
  expect(75 - Object.values(character.attrs).reduce((sum, value) => sum + value, 0)).toBe(15);
  expect(character.levels.every((entry) => entry.abilities.length + entry.talents.length === 0)).toBe(true);
  expect(reset.level).toBe(raised.level);
  expect(reset.removed).toEqual([]);
});

test('resetCharacter on a blank slot changes nothing', () => {
  const base = initialState();
  const state: State = { ...base, build: { ...base.build, active: 2 } };
  expect(reducer(state, { type: 'resetCharacter' })).toBe(state);
});

test('replaceCharacter swaps the active character and sanitizes it', () => {
  const base = initialState();
  const state: State = { ...base, level: 4 };
  // A talent the fighter cannot take is removed by sanitize, which is how the test sees it ran.
  const made = newCharacter('Random one');
  const tampered: Character = {
    ...made,
    levels: made.levels.map((entry, index) =>
      index === 1 ? { ...entry, talents: [greaterLayOnHandsId] } : entry,
    ),
  };
  const next = reducer(state, { type: 'replaceCharacter', character: tampered });
  expect(next.build.slots[0]!.name).toBe('Random one');
  expect(next.build.slots[0]!.levels[1]!.talents).toEqual([]);
  expect(next.removed.length).toBe(1);
  expect(next.level).toBe(4);
});

test('replaceCharacter acts on the active slot only', () => {
  const state = partyState();
  const made = newCharacter('Slot two');
  const next = reducer({ ...state, build: { ...state.build, active: 2 } }, {
    type: 'replaceCharacter',
    character: made,
  });
  expect(next.build.slots[0]).toBe(state.build.slots[0]);
  expect(next.build.slots[1]!.name).toBe('Slot two');
});

test('resetBuild clears the whole party back to a single Watcher', () => {
  const state = { ...partyState(), level: 7, removed: [{ level: 2, type: 'ability' as const, name: 'x' }] };
  const reset = reducer(state, { type: 'resetBuild' });
  expect(reset.build.mode).toBe('single');
  expect(reset.build.active).toBe(1);
  expect(reset.build.slots[0]?.kind).toBe('custom');
  expect(reset.build.slots[0]?.name).toBe('Watcher');
  expect(reset.build.slots.slice(1)).toEqual([null, null, null, null, null]);
  expect(reset.build.notes).toBe('');
  expect(reset.level).toBe(1);
  expect(reset.removed).toEqual([]);
  expect(reset.moved).toEqual([]);
  expect(reset.noticeDone).toBe(false);
});

const EDER = 2;

function partyState(): State {
  const base = initialState();
  return {
    ...base,
    build: {
      ...base.build,
      mode: 'party',
      slots: [base.build.slots[0], makeCompanion(EDER), null, null, null, null],
    },
  };
}

test('setMode keeps the slots and single mode makes the Watcher active', () => {
  const start = initialState();
  const party = reducer(start, { type: 'setMode', mode: 'party' });
  expect(party.build.mode).toBe('party');
  expect(party.build.slots).toEqual(start.build.slots);
  const away: State = { ...party, build: { ...party.build, active: 2 } };
  const single = reducer(away, { type: 'setMode', mode: 'single' });
  expect(single.build.mode).toBe('single');
  expect(single.build.active).toBe(1);
});

test('selectSlot takes a filled slot, starts at level 1 and ignores the rest', () => {
  const state: State = { ...partyState(), level: 5 };
  const picked = reducer(state, { type: 'selectSlot', slot: 2 });
  expect(picked.build.active).toBe(2);
  expect(picked.level).toBe(1);
  expect(reducer(state, { type: 'selectSlot', slot: 3 })).toBe(state);
  expect(reducer(state, { type: 'selectSlot', slot: 0 })).toBe(state);
  expect(reducer(state, { type: 'selectSlot', slot: 7 })).toBe(state);
});

test('setSlot makes a custom adventurer named for its slot', () => {
  const next = reducer(initialState(), { type: 'setSlot', slot: 2, content: 'custom' });
  const made = next.build.slots[1]!;
  expect(made.kind).toBe('custom');
  expect(made.name).toBe('Adventurer 2');
});

test('a companion moves to its new slot instead of appearing twice', () => {
  const once = reducer(initialState(), { type: 'setSlot', slot: 2, content: { companionId: EDER } });
  const moved = reducer(once, { type: 'setSlot', slot: 3, content: { companionId: EDER } });
  expect(moved.build.slots[1]).toBeNull();
  expect(moved.build.slots[2]!.kind).toBe('companion');
  expect(moved.build.slots[2]!.companionId).toBe(EDER);
});

test('setSlot ignores slot 0 and slots above 6', () => {
  const state = initialState();
  expect(reducer(state, { type: 'setSlot', slot: 0, content: 'custom' })).toBe(state);
  expect(reducer(state, { type: 'setSlot', slot: 7, content: 'custom' })).toBe(state);
});

test('emptying the active slot makes the Watcher active', () => {
  const state: State = { ...partyState(), build: { ...partyState().build, active: 2 } };
  const empty = reducer(state, { type: 'setSlot', slot: 2, content: 'empty' });
  expect(empty.build.slots[1]).toBeNull();
  expect(empty.build.active).toBe(1);
});

test("a companion's identity and attributes are fixed", () => {
  const state: State = { ...partyState(), build: { ...partyState().build, active: 2 } };
  expect(reducer(state, { type: 'setName', name: 'Not Eder' })).toBe(state);
  expect(reducer(state, { type: 'setRace', raceId: 2 })).toBe(state);
  expect(reducer(state, { type: 'changeAttr', key: 'mig', delta: 1 })).toBe(state);
  expect(
    reducer(state, { type: 'togglePick', pick: 'ability', id: byName(DATA.abilities, 'Frenzy').id }),
  ).toBe(state);
});

test('a companion can still plan picks above level 1', () => {
  const state: State = {
    ...partyState(),
    build: { ...partyState().build, active: 2 },
    level: 2,
  };
  const offer = availableTalents(state.build.slots[1]!, 2)[0]!;
  const picked = reducer(state, { type: 'togglePick', pick: 'talent', id: offer.id });
  expect(picked.build.slots[1]!.levels[1]!.talents).toContain(offer.id);
});

test('resetCharacter on a companion restores the data file character', () => {
  const state: State = { ...partyState(), build: { ...partyState().build, active: 2 } };
  expect(reducer(state, { type: 'resetCharacter' }).build.slots[1]).toEqual(makeCompanion(EDER));
});

