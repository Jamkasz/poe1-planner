export type AttrKey = 'mig' | 'con' | 'dex' | 'per' | 'int' | 'res';
export type SkillKey = 'stealth' | 'athletics' | 'lore' | 'mechanics' | 'survival';
export type ClassKey =
  | 'barbarian'
  | 'chanter'
  | 'cipher'
  | 'druid'
  | 'fighter'
  | 'monk'
  | 'paladin'
  | 'priest'
  | 'ranger'
  | 'rogue'
  | 'wizard';
export const ATTR_KEYS: AttrKey[] = ['mig', 'con', 'dex', 'per', 'int', 'res'];
export const SKILL_KEYS: SkillKey[] = ['stealth', 'athletics', 'lore', 'mechanics', 'survival'];
export interface Attribute {
  key: AttrKey;
  name: string;
  abbr: string;
  effects: { amount: number; unit: '%' | ''; label: string }[];
}
export interface Skill {
  key: SkillKey;
  name: string;
}
export interface Race {
  id: number;
  name: string;
  group: string;
  playable: boolean;
  attrBonus: Partial<Record<AttrKey, number>>;
  abilityName: string;
  abilityText: string;
  icon: string;
}
/**
 * `Background` and `Culture` carry an emblem file under `public/icons/`, fetched by
 * `npm run import-data`. Midwife, Trapper, Eir Glanfath and Naasitaq have no emblem on the wiki, so
 * their `icon` is empty and the UI shows a bare slot: never invent art or a placeholder for them.
 */
export interface Background {
  id: number;
  name: string;
  icon: string;
  description: string;
  skillBonus: Partial<Record<SkillKey, number>>;
}
export interface Culture {
  id: number;
  name: string;
  icon: string;
  description: string;
  playable: boolean;
  attrBonus: Partial<Record<AttrKey, number>>;
  backgroundIds: number[];
}
export interface SubOption {
  id: number;
  name: string;
  /**
   * Wiki emblem file in public/icons; absent where the wiki has none (paladin orders).
   * The ranger Lion uses pet-lion.png because the wiki's Lion Companion page shows the cat
   * icon (companion_cat_icon.png); it is the Lion's own wiki file, not a copy of the cat pet's.
   */
  icon?: string;
  playable: boolean;
}
export interface ClassDef {
  id: number;
  key: ClassKey;
  name: string;
  description: string;
  icon: string;
  endurancePerLevel: number;
  healthMult: number;
  accuracy: number;
  deflection: number;
  skillBonus: Partial<Record<SkillKey, number>>;
  pickNoun: string;
  sub: { label: string; options: SubOption[] } | null;
}
export type AbilityKind = 'ability' | 'spell' | 'power' | 'invocation' | 'phrase';
export interface Ability {
  id: number;
  name: string;
  icon: string;
  classId: number;
  kind: AbilityKind;
  tier: number | null;
  learnLevel: number;
  learn: 'pick' | 'auto';
  subId: number | null;
  activation: string;
  uses: string;
  effects: string[];
  description: string;
  wiki: string;
}
export interface Talent {
  id: number;
  name: string;
  icon: string;
  group: string;
  classIds: number[];
  notClassId: number | null;
  subId: number | null;
  minLevel: number;
  requiresAbilityIds: number[];
  requiresTalentIds: number[];
  excludesTalentIds: number[];
  effects: string[];
  description: string;
  wiki: string;
}
/**
 * A story companion. The identity, the attributes and the level 1 abilities and phrases are fixed:
 * `makeCompanion` builds a character from this record and the UI never lets them change.
 */
export interface Companion {
  id: number;
  name: string;
  raceId: number;
  cultureId: number;
  backgroundId: number;
  classId: number;
  subId: number | null;
  attrs: Record<AttrKey, number>;
  level1AbilityNames: string[];
  level1PhraseNames: string[];
  portrait: string;
}
