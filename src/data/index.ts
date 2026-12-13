import type {
  Ability,
  Attribute,
  Background,
  ClassDef,
  Companion,
  Culture,
  Race,
  Skill,
  Talent,
} from './types';
import type { Character, LevelPlan } from '../rules/build';
import attributesJson from './attributes.json';
import skillsJson from './skills.json';
import racesJson from './races.json';
import culturesJson from './cultures.json';
import backgroundsJson from './backgrounds.json';
import classesJson from './classes.json';
import abilitiesJson from './abilities.json';
import talentsJson from './talents.json';
import companionsJson from './companions.json';

const attributes = attributesJson as unknown as Attribute[];
const skills = skillsJson as unknown as Skill[];
const races = racesJson as unknown as Race[];
const cultures = culturesJson as unknown as Culture[];
const backgrounds = backgroundsJson as unknown as Background[];
const classes = classesJson as unknown as ClassDef[];
const abilities = abilitiesJson as unknown as Ability[];
const talents = talentsJson as unknown as Talent[];
const companions = companionsJson as unknown as Companion[];

export const DATA: {
  attributes: Attribute[];
  skills: Skill[];
  races: Race[];
  cultures: Culture[];
  backgrounds: Background[];
  classes: ClassDef[];
  abilities: Ability[];
  talents: Talent[];
  companions: Companion[];
} = {
  attributes,
  skills,
  races,
  cultures,
  backgrounds,
  classes,
  abilities,
  talents,
  companions,
};

export function byId<T extends { id: number }>(list: T[], id: number): T | undefined {
  return list.find((item) => item.id === id);
}

export function byName<T extends { name: string }>(list: T[], name: string): T {
  const found = list.find((item) => item.name === name);
  if (!found) throw new Error('not found: ' + name);
  return found;
}

/** Must match MAX_LEVEL in `rules/build`; kept local so the data layer does not import the rules. */
const LEVEL_COUNT = 16;

function emptyPlan(): LevelPlan {
  return {
    abilities: [],
    phrases: [],
    talents: [],
    skills: { stealth: 0, athletics: 0, lore: 0, mechanics: 0, survival: 0 },
  };
}

/**
 * Builds a fixed companion character. The identity, the attributes and the level 1 lists come from
 * `DATA.companions`; the ability and phrase names are resolved to their ids here, so a bad name
 * fails loudly instead of producing a half-filled level.
 */
export function makeCompanion(companionId: number): Character {
  const companion = byId(companions, companionId);
  if (!companion) throw new Error('unknown companion: ' + companionId);
  const levels = Array.from({ length: LEVEL_COUNT }, emptyPlan);
  levels[0] = {
    ...emptyPlan(),
    abilities: companion.level1AbilityNames.map((name) => byName(abilities, name).id),
    phrases: companion.level1PhraseNames.map((name) => byName(abilities, name).id),
  };
  return {
    kind: 'companion',
    companionId,
    name: companion.name,
    raceId: companion.raceId,
    cultureId: companion.cultureId,
    backgroundId: companion.backgroundId,
    classId: companion.classId,
    subId: companion.subId,
    attrs: { ...companion.attrs },
    levels,
  };
}
