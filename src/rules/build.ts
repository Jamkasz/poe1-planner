import { DATA } from '../data';
import type { AttrKey, SkillKey } from '../data/types';
import { emptyGear } from './gear';
import type { Gear } from './gear';

export const MAX_LEVEL = 16;

export interface LevelPlan {
  abilities: number[];
  phrases: number[];
  talents: number[];
  skills: Record<SkillKey, number>;
}

export interface Character {
  kind: 'custom' | 'companion';
  companionId: number | null;
  name: string;
  raceId: number;
  cultureId: number;
  backgroundId: number;
  classId: number;
  subId: number | null;
  attrs: Record<AttrKey, number>;
  levels: LevelPlan[];
  gear: Gear;
}

export interface Build {
  mode: 'single' | 'party';
  /** The active slot as the player sees it, 1 to 6; the array position is this minus one. */
  active: number;
  slots: (Character | null)[];
  notes: string;
}

export interface Removal {
  level: number;
  type: 'ability' | 'phrase' | 'talent' | 'skill' | 'gear';
  name: string;
  /** The pick's own id, kept for ability, phrase and talent; a skill has none. */
  id?: number;
}

export function emptyLevel(): LevelPlan {
  return {
    abilities: [],
    phrases: [],
    talents: [],
    skills: { stealth: 0, athletics: 0, lore: 0, mechanics: 0, survival: 0 },
  };
}

export function newCharacter(name = 'Watcher'): Character {
  const culture = DATA.cultures.find((item) => item.id === 1);
  const backgroundId = culture?.backgroundIds[0] ?? 1;
  const attrs: Record<AttrKey, number> = {
    mig: 10,
    con: 10,
    dex: 10,
    per: 10,
    int: 10,
    res: 10,
  };
  return {
    kind: 'custom',
    companionId: null,
    name,
    raceId: 1,
    cultureId: 1,
    backgroundId,
    classId: 1,
    subId: null,
    attrs,
    levels: Array.from({ length: MAX_LEVEL }, () => emptyLevel()),
    gear: emptyGear(),
  };
}

export function newBuild(): Build {
  return {
    mode: 'single',
    active: 1,
    slots: [newCharacter(), null, null, null, null, null],
    notes: '',
  };
}
