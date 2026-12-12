import { DATA } from '../data';
import type { AttrKey, SkillKey } from '../data/types';
import { canChangeAttr } from './attrs';
import { newBuild } from './build';
import type { Build, Character, Removal } from './build';
import { canLowerSkill, canRaiseSkill } from './skills';

export interface State {
  build: Build;
  level: number;
  removed: Removal[];
  fromLink: boolean;
}

export type Action =
  | { type: 'setName'; name: string }
  | { type: 'setRace'; raceId: number }
  | { type: 'setCulture'; cultureId: number }
  | { type: 'setBackground'; backgroundId: number }
  | { type: 'setClass'; classId: number }
  | { type: 'setSub'; subId: number }
  | { type: 'changeAttr'; key: AttrKey; delta: 1 | -1 }
  | { type: 'selectLevel'; level: number }
  | { type: 'changeSkill'; key: SkillKey; delta: 1 | -1 };

export function initialState(): State {
  return { build: newBuild(), level: 1, removed: [], fromLink: false };
}

function updateActive(state: State, update: (character: Character) => Character): State {
  const index = state.build.active;
  const current = state.build.slots[index];
  if (!current) return state;
  return {
    ...state,
    build: {
      ...state.build,
      slots: state.build.slots.map((slot, i) => (i === index ? update(current) : slot)),
    },
    fromLink: false,
  };
}

export function reducer(state: State, action: Action): State {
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
        const firstPlayable = klass?.sub?.options.find((option) => option.playable);
        return {
          ...character,
          classId: action.classId,
          subId: firstPlayable ? firstPlayable.id : null,
        };
      });

    case 'setSub':
      return updateActive(state, (character) => ({ ...character, subId: action.subId }));

    case 'changeAttr': {
      const character = state.build.slots[state.build.active];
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

    case 'changeSkill': {
      const character = state.build.slots[state.build.active];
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

    default: {
      const exhaustive: never = action;
      void exhaustive;
      return state;
    }
  }
}
