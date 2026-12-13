import { DATA, makeCompanion } from '../data';
import type { AttrKey, SkillKey } from '../data/types';
import { canChangeAttr } from './attrs';
import { newBuild, newCharacter } from './build';
import type { Build, Character, Removal } from './build';
import { setGear } from './gear';
import type { GearTarget } from './gear';
import { availableAbilities, availablePhrases, availableTalents, sanitize } from './picks';
import type { MovedPick } from './picks';
import { picksAt } from './progression';
import { canLowerSkill, canRaiseSkill } from './skills';

export interface State {
  build: Build;
  level: number;
  removed: Removal[];
  fromLink: boolean;
  /** The build the page was loaded with (from a link or the autosave), or null before that. */
  loadedWith: Build | null;
  /** The picks a link had to have re-laid out when it opened, or none. */
  moved: MovedPick[];
  /**
   * True once the player has read the notice for this opening, so the toast does not return with
   * the rearranged sentence after the removal sentence is dismissed. The level note and the row
   * labels use `moved`, which stays, so that lasting part still shows.
   */
  noticeDone: boolean;
}

// Data ids of the two classes whose sub choice (spirit form, deity) changes what is granted.
const DRUID_ID = DATA.classes.find((klass) => klass.key === 'druid')?.id;
const PRIEST_ID = DATA.classes.find((klass) => klass.key === 'priest')?.id;

export type Action =
  | { type: 'setMode'; mode: 'single' | 'party' }
  | { type: 'selectSlot'; slot: number }
  | { type: 'setSlot'; slot: number; content: 'empty' | 'custom' | { companionId: number } }
  | { type: 'setName'; name: string }
  | { type: 'setRace'; raceId: number }
  | { type: 'setCulture'; cultureId: number }
  | { type: 'setBackground'; backgroundId: number }
  | { type: 'setClass'; classId: number }
  | { type: 'setSub'; subId: number }
  | { type: 'changeAttr'; key: AttrKey; delta: 1 | -1 }
  | { type: 'selectLevel'; level: number }
  | { type: 'changeSkill'; key: SkillKey; delta: 1 | -1 }
  | { type: 'togglePick'; pick: 'ability' | 'phrase' | 'talent'; id: number }
  | { type: 'setGear'; target: GearTarget; itemId: number | null }
  | { type: 'setNotes'; notes: string }
  | { type: 'load'; build: Build; fromLink: boolean; removed?: Removal[]; moved?: MovedPick[] }
  | { type: 'resetCharacter' }
  | { type: 'resetBuild' }
  | { type: 'replaceCharacter'; character: Character }
  | { type: 'dismissRemoved' };

export function initialState(): State {
  return {
    build: newBuild(),
    level: 1,
    removed: [],
    fromLink: false,
    loadedWith: null,
    moved: [],
    noticeDone: false,
  };
}

function updateActive(state: State, update: (character: Character) => Character): State {
  const index = state.build.active - 1;
  const current = state.build.slots[index];
  if (!current) return state;
  const { character, removed } = sanitize(update(current));
  return {
    ...state,
    build: {
      ...state.build,
      slots: state.build.slots.map((slot, i) => (i === index ? character : slot)),
    },
    removed,
    fromLink: false,
    // A fresh removal is news again; an edit that removed nothing leaves a read notice read.
    noticeDone: removed.length > 0 ? false : state.noticeDone,
  };
}

export function reducer(state: State, action: Action): State {
  const active = state.build.slots[state.build.active - 1];
  if (active?.kind === 'companion') {
    const identity =
      action.type === 'setName' ||
      action.type === 'setRace' ||
      action.type === 'setCulture' ||
      action.type === 'setBackground' ||
      action.type === 'setClass' ||
      action.type === 'setSub';
    // A companion's identity and attributes are the data file's; only levels 2 to 16 are planned.
    if (identity || action.type === 'changeAttr') return state;
    if (action.type === 'togglePick' && state.level === 1) return state;
  }

  switch (action.type) {
    case 'setName':
      return updateActive(state, (character) => ({
        ...character,
        name: Array.from(action.name).slice(0, 32).join(''),
      }));

    case 'setRace':
      return updateActive(state, (character) => ({ ...character, raceId: action.raceId }));

    case 'setCulture':
      return updateActive(state, (character) => {
        const culture = DATA.cultures.find((item) => item.id === action.cultureId);
        const backgroundId =
          culture && !culture.backgroundIds.includes(character.backgroundId)
            ? (culture.backgroundIds[0] ?? character.backgroundId)
            : character.backgroundId;
        return { ...character, cultureId: action.cultureId, backgroundId };
      });

    case 'setBackground':
      return updateActive(state, (character) => ({
        ...character,
        backgroundId: action.backgroundId,
      }));

    case 'setClass':
      return updateActive(state, (character) => {
        const klass = DATA.classes.find((item) => item.id === action.classId);
        // A spirit form or a deity changes what the character is granted, so it starts unchosen.
        // An order only changes flavour, so its first playable one stands in.
        const chosenByPlayer = action.classId === DRUID_ID || action.classId === PRIEST_ID;
        const firstPlayable = klass?.sub?.options.find((option) => option.playable);
        return {
          ...character,
          classId: action.classId,
          subId: chosenByPlayer || !firstPlayable ? null : firstPlayable.id,
        };
      });

    case 'setSub':
      return updateActive(state, (character) => ({ ...character, subId: action.subId }));

    case 'changeAttr': {
      const character = state.build.slots[state.build.active - 1];
      if (!character || !canChangeAttr(character, action.key, action.delta)) return state;
      return updateActive(state, (current) => ({
        ...current,
        attrs: { ...current.attrs, [action.key]: current.attrs[action.key] + action.delta },
      }));
    }

    case 'selectLevel': {
      if (!Number.isInteger(action.level) || action.level < 1 || action.level > 16) return state;
      if (action.level === state.level) return state;
      return { ...state, level: action.level };
    }

    // Party and slots. Slot numbers are 1-based everywhere outside the array, the Watcher's is 1.
    case 'setMode':
      if (action.mode === state.build.mode) return state;
      return {
        ...state,
        build: {
          ...state.build,
          mode: action.mode,
          active: action.mode === 'single' ? 1 : state.build.active,
        },
        fromLink: false,
      };

    case 'selectSlot': {
      if (!Number.isInteger(action.slot) || action.slot < 1 || action.slot > 6) return state;
      if (!state.build.slots[action.slot - 1]) return state;
      if (action.slot === state.build.active && state.level === 1) return state;
      // Choosing a slot starts that character's sheet at its first page.
      return { ...state, build: { ...state.build, active: action.slot }, level: 1 };
    }

    case 'setSlot': {
      const slot = action.slot;
      // Slot 0 and slots above 6 do not exist; the Watcher's slot 1 is set only by single mode.
      if (!Number.isInteger(slot) || slot < 1 || slot > 6) return state;
      const index = slot - 1;
      const content = action.content;
      let slots: (Character | null)[];
      if (typeof content === 'object') {
        const companionId = content.companionId;
        const companion = DATA.companions.find((item) => item.id === companionId);
        // An unknown id would make a character the data cannot describe, so nothing changes.
        if (!companion) return state;
        const made = makeCompanion(companion.id);
        // A story companion is in one slot only: the old slot is emptied first (F19).
        slots = state.build.slots.map((item, position) => {
          if (position === index) return made;
          if (item?.kind === 'companion' && item.companionId === companion.id) return null;
          return item;
        });
      } else if (content === 'custom') {
        slots = state.build.slots.map((item, position) =>
          position === index ? newCharacter(`Adventurer ${slot}`) : item,
        );
      } else {
        slots = state.build.slots.map((item, position) => (position === index ? null : item));
      }
      const active = slots[state.build.active - 1] ? state.build.active : 1;
      return { ...state, build: { ...state.build, slots, active }, fromLink: false };
    }

    case 'changeSkill': {      const character = state.build.slots[state.build.active - 1];
      if (!character) return state;
      const allowed =
        action.delta === 1
          ? canRaiseSkill(character, action.key, state.level)
          : canLowerSkill(character, action.key, state.level);
      if (!allowed) return state;
      return updateActive(state, (current) => ({
        ...current,
        levels: current.levels.map((entry, index) =>
          index === state.level - 1
            ? {
                ...entry,
                skills: {
                  ...entry.skills,
                  [action.key]: entry.skills[action.key] + action.delta,
                },
              }
            : entry,
        ),
      }));
    }

    case 'togglePick': {
      const character = state.build.slots[state.build.active - 1];
      if (!character) return state;
      const level = state.level;
      const entry = character.levels[level - 1];
      if (!entry) return state;
      const field = action.pick === 'talent' ? 'talents' : action.pick === 'phrase' ? 'phrases' : 'abilities';

      if (entry[field].includes(action.id)) {
        return updateActive(state, (current) => ({
          ...current,
          levels: current.levels.map((item, index) =>
            index === level - 1
              ? { ...item, [field]: item[field].filter((id) => id !== action.id) }
              : item,
          ),
        }));
      }

      const offered =
        action.pick === 'ability'
          ? availableAbilities(character, level).some((item) => item.id === action.id)
          : action.pick === 'phrase'
            ? availablePhrases(character, level).some((item) => item.id === action.id)
            : availableTalents(character, level).some((item) => item.id === action.id);
      if (!offered) return state;

      const classKey = DATA.classes.find((item) => item.id === character.classId)?.key;
      if (!classKey) return state;
      const quota = picksAt(classKey, level);
      const limit =
        action.pick === 'ability' ? quota.abilities : action.pick === 'phrase' ? quota.phrases : quota.talents;
      if (entry[field].length >= limit) return state;

      return updateActive(state, (current) => ({
        ...current,
        levels: current.levels.map((item, index) =>
          index === level - 1 ? { ...item, [field]: [...item[field], action.id] } : item,
        ),
      }));
    }

    // Gear is worn by the active character; the target and the item rule live in `gear.ts`.
    case 'setGear': {
      const character = state.build.slots[state.build.active - 1];
      if (!character) return state;
      const currentGear = character.gear;
      const nextGear = setGear(character, action.target, action.itemId);
      if (nextGear === currentGear) return state;
      return updateActive(state, (current) => ({ ...current, gear: nextGear }));
    }

    // Notes belong to the build, one string for the active character, so switching level or class
  // never clears them. The field cuts to 500 too; this is the rule the app relies on.
    case 'setNotes':
    return {
      ...state,
      build: { ...state.build, notes: Array.from(action.notes).slice(0, 500).join('') },
      fromLink: false,
    };

  case 'dismissRemoved':
      // The whole notice was read: keep what it said on the sheet (the level note and the row
      // labels live in `moved`), but do not show the toast again.
      return { ...state, removed: [], noticeDone: true };

    // A link or an autosaved build arrives whole and starts on level 1. A build from a link is not
    // saved until the player edits it, so opening someone's link never overwrites their own build.
    // Whatever the link lost travels with it, so the player is told once the sheet is on screen.
    case 'load':
      return {
        build: action.build,
        level: 1,
        removed: action.removed ?? [],
        fromLink: action.fromLink,
        loadedWith: action.build,
        moved: action.moved ?? [],
        noticeDone: false,
      };

    case 'replaceCharacter': {
      const index = state.build.active - 1;
      if (!state.build.slots[index]) return state;
      const { character, removed } = sanitize(action.character);
      return {
        ...state,
        build: {
          ...state.build,
          slots: state.build.slots.map((slot, i) => (i === index ? character : slot)),
        },
        removed,
        fromLink: false,
        // Fresh removals are news again; a swap that removed nothing leaves a read notice read.
        noticeDone: removed.length > 0 ? false : state.noticeDone,
      };
    }

    // Reset the whole party: single mode, a fresh Watcher in slot 1 and empty slots after it.
    case 'resetBuild':
      return {
        ...initialState(),
        loadedWith: state.loadedWith,
      };

    // Reset clears the choices and keeps only the name, as the dialog promises.
    case 'resetCharacter': {
      const index = state.build.active - 1;
      const current = state.build.slots[index];
      if (!current) return state;
      const fresh =
        current.kind === 'companion' && current.companionId !== null
          ? makeCompanion(current.companionId)
          : newCharacter(current.name);
      return {
        ...state,
        build: {
          ...state.build,
          slots: state.build.slots.map((slot, i) => (i === index ? fresh : slot)),
        },
        removed: [],
        fromLink: false,
        // The reset makes a new character: no part of a link's notice belongs to it any more.
        moved: [],
        noticeDone: false,
      };
    }

    default: {
      const exhaustive: never = action;
      void exhaustive;
      return state;
    }
  }
}
