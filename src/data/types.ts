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
export interface Background {
  id: number;
  name: string;
  description: string;
  skillBonus: Partial<Record<SkillKey, number>>;
}
export interface Culture {
  id: number;
  name: string;
  description: string;
  playable: boolean;
  attrBonus: Partial<Record<AttrKey, number>>;
  backgroundIds: number[];
}
export interface SubOption {
  id: number;
  name: string;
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
