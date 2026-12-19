import { DATA } from '../data';
import type { Character } from './build';
import { BODY_SLOTS } from './gear';

export type AttrKey = 'mig' | 'con' | 'dex' | 'per' | 'int' | 'res';
export type DefenseKey = 'deflection' | 'fortitude' | 'reflex' | 'will';
export type GearStatKey = AttrKey | DefenseKey;

export interface GearBonus {
  stat: GearStatKey;
  value: number;
  raw: string;
}

export interface ParsedItemEffects {
  bonuses: GearBonus[];
  /** Lines (or parts of lines) that could not be parsed as numeric stat bonuses. */
  unparsed: string[];
}

export interface WornItemInput {
  name: string;
  effects: string[];
}

export interface SuppressedBonus {
  stat: GearStatKey;
  value: number;
  itemName: string;
}

export interface ResolvedStatBonus {
  stat: GearStatKey;
  value: number;
  itemName: string;
  suppressed: SuppressedBonus[];
}

export type ResolvedGearEffects = Partial<Record<GearStatKey, ResolvedStatBonus>>;

const STAT_BY_LABEL: Record<string, GearStatKey> = {
  might: 'mig',
  constitution: 'con',
  dexterity: 'dex',
  perception: 'per',
  intellect: 'int',
  resolve: 'res',
  deflection: 'deflection',
  fortitude: 'fortitude',
  reflex: 'reflex',
  will: 'will',
};

const BONUS_TOKEN_RE =
  /\b(?:Of\s+(Might|Constitution|Dexterity|Perception|Intellect|Resolve|Deflection|Fortitude|Reflex|Will)\s+([+-]?\d+)|(Deflection)\s*([+-]\d+))\b/gi;

/**
 * Parse one item's raw effect lines from `items.json` into structured numeric
 * bonuses and a list of unparsed/text-only effect notes.
 */
export function parseItemEffects(effects: string[]): ParsedItemEffects {
  const bonuses: GearBonus[] = [];
  const unparsed: string[] = [];

  for (const line of effects) {
    const trimmed = line.trim();
    if (!trimmed) continue;

    BONUS_TOKEN_RE.lastIndex = 0;
    const matches: { index: number; length: number; bonus: GearBonus }[] = [];
    let m: RegExpExecArray | null;
    while ((m = BONUS_TOKEN_RE.exec(trimmed)) !== null) {
      const label = (m[1] ?? m[3]).toLowerCase();
      const rawNum = m[2] ?? m[4];
      const value = Number.parseInt(rawNum, 10);
      const stat = STAT_BY_LABEL[label];
      if (!stat || Number.isNaN(value)) continue;
      matches.push({
        index: m.index,
        length: m[0].length,
        bonus: { stat, value, raw: m[0] },
      });
    }

    if (matches.length === 0) {
      unparsed.push(trimmed);
      continue;
    }

    for (const match of matches) {
      bonuses.push(match.bonus);
    }

    // Preserve any leftover non-numeric text on mixed lines as an unparsed note.
    let remainder = '';
    let cursor = 0;
    for (const match of matches) {
      remainder += trimmed.slice(cursor, match.index);
      cursor = match.index + match.length;
    }
    remainder += trimmed.slice(cursor);
    const cleanedRemainder = remainder.replace(/\s+/g, ' ').trim();
    if (cleanedRemainder) {
      unparsed.push(cleanedRemainder);
    }
  }

  return { bonuses, unparsed };
}

/**
 * Combine bonuses from the worn items (already restricted to the active weapon
 * set by the caller) using PoE1's highest-wins rule per stat. Lower bonuses
 * from other items are recorded as suppressed rather than added.
 */
export function resolveWornGearEffects(wornItems: WornItemInput[]): ResolvedGearEffects {
  const resolved: ResolvedGearEffects = {};

  for (const item of wornItems) {
    const { bonuses } = parseItemEffects(item.effects);
    for (const bonus of bonuses) {
      const current = resolved[bonus.stat];
      if (!current) {
        resolved[bonus.stat] = {
          stat: bonus.stat,
          value: bonus.value,
          itemName: item.name,
          suppressed: [],
        };
        continue;
      }

      if (bonus.value > current.value) {
        const suppressed: SuppressedBonus[] = [
          { stat: current.stat, value: current.value, itemName: current.itemName },
          ...current.suppressed,
        ];
        resolved[bonus.stat] = {
          stat: bonus.stat,
          value: bonus.value,
          itemName: item.name,
          suppressed,
        };
      } else {
        // Equal or lower bonus is suppressed; first item wins on ties.
        current.suppressed.push({
          stat: bonus.stat,
          value: bonus.value,
          itemName: item.name,
        });
      }
    }
  }

  return resolved;
}

/**
 * Collect the items worn in body slots plus the active weapon set only.
 * Inactive weapon sets are ignored.
 */
export function wornItemsForEffects(c: Character, activeSet = 0): WornItemInput[] {
  const worn: WornItemInput[] = [];
  const pushById = (id: number | null | undefined) => {
    if (id === null || id === undefined) return;
    const item = DATA.items.find((entry) => entry.id === id);
    if (item) worn.push({ name: item.name, effects: item.effects });
  };

  for (const slot of BODY_SLOTS) {
    pushById(c.gear.body[slot]);
  }
  const set = c.gear.sets[activeSet];
  if (set) {
    pushById(set.main);
    pushById(set.off);
  }

  return worn;
}

/** Resolve all worn-item stat bonuses for a character (active weapon set only). */
export function gearEffectsForCharacter(c: Character, activeSet = 0): ResolvedGearEffects {
  return resolveWornGearEffects(wornItemsForEffects(c, activeSet));
}
