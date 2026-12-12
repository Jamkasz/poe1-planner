import type { Ability, Attribute, Background, ClassDef, Culture, Race, Skill, Talent } from './types';
import attributesJson from './attributes.json';
import skillsJson from './skills.json';
import racesJson from './races.json';
import culturesJson from './cultures.json';
import backgroundsJson from './backgrounds.json';
import classesJson from './classes.json';
import abilitiesJson from './abilities.json';
import talentsJson from './talents.json';

const attributes = attributesJson as unknown as Attribute[];
const skills = skillsJson as unknown as Skill[];
const races = racesJson as unknown as Race[];
const cultures = culturesJson as unknown as Culture[];
const backgrounds = backgroundsJson as unknown as Background[];
const classes = classesJson as unknown as ClassDef[];
const abilities = abilitiesJson as unknown as Ability[];
const talents = talentsJson as unknown as Talent[];

export const DATA: {
  attributes: Attribute[];
  skills: Skill[];
  races: Race[];
  cultures: Culture[];
  backgrounds: Background[];
  classes: ClassDef[];
  abilities: Ability[];
  talents: Talent[];
} = {
  attributes,
  skills,
  races,
  cultures,
  backgrounds,
  classes,
  abilities,
  talents,
};

export function byId<T extends { id: number }>(list: T[], id: number): T | undefined {
  return list.find((item) => item.id === id);
}

export function byName<T extends { name: string }>(list: T[], name: string): T {
  const found = list.find((item) => item.name === name);
  if (!found) throw new Error('not found: ' + name);
  return found;
}
