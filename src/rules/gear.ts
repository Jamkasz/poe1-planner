import { DATA } from '../data';
import type { Item } from '../data';
import type { Character } from './build';

/**
 * The body slots a character wears, in the order the wire layout and the panel use.
 * Two ring slots are separate so a second ring can be chosen.
 */
export const BODY_SLOTS = ['head', 'neck', 'armor', 'hands', 'ring1', 'ring2', 'feet', 'waist'] as const;
export type BodySlot = (typeof BODY_SLOTS)[number];

/** Four sets always exist; `weaponSetCount` says how many the character may use. */
export const MAX_SETS = 4;

export interface Gear {
  body: Record<BodySlot, number | null>;
  sets: { main: number | null; off: number | null }[];
}

/** A weapon slot is a set number and a hand, so a picker knows exactly which row it fills. */
export interface WeaponTarget {
  set: number;
  hand: 'main' | 'off';
}

export type GearTarget = BodySlot | WeaponTarget;

export function emptyGear(): Gear {
  return {
    body: { head: null, neck: null, armor: null, hands: null, ring1: null, ring2: null, feet: null, waist: null },
    sets: Array.from({ length: MAX_SETS }, () => ({ main: null, off: null })),
  };
}

function isWeaponTarget(target: GearTarget): target is WeaponTarget {
  return typeof target === 'object' && target !== null;
}

const ISLAND_AUMAUA_NAME = 'Island Aumaua';
const ARMS_BEARER_NAME = 'Arms Bearer';

function talentKnown(c: Character, name: string): boolean {
  const talent = DATA.talents.find((entry) => entry.name === name);
  if (!talent) return false;
  return c.levels.some((level) => level.talents.includes(talent.id));
}

/**
 * How many weapon sets this character may use.
 * Owner approved option A on 2026-12-13: the game data says only Arms Bearer adds a set;
 * Quick Switch changes weapon swap recovery and is deliberately not counted here.
 */
export function weaponSetCount(c: Character): number {
  const race = DATA.races.find((entry) => entry.id === c.raceId);
  let count = 2;
  if (race?.name === ISLAND_AUMAUA_NAME) count += 1;
  if (talentKnown(c, ARMS_BEARER_NAME)) count += 1;
  return Math.min(count, MAX_SETS);
}

function itemById(id: number | null): Item | undefined {
  if (id === null) return undefined;
  return DATA.items.find((item) => item.id === id);
}

/** Is this item a unique one already worn in the character's other body slot? */
function wornElsewhere(c: Character, item: Item, except: BodySlot): boolean {
  if (!item.unique) return false;
  return BODY_SLOTS.some((slot) => {
    if (slot === except) return false;
    const other = itemById(c.gear.body[slot]);
    return other !== undefined && other.unique && other.name === item.name;
  });
}

function itemsInSlots(slots: readonly Item['slot'][], c: Character, except: BodySlot): Item[] {
  return DATA.items.filter((item) => slots.includes(item.slot) && !wornElsewhere(c, item, except));
}

/**
 * The items a target may take, with the character's own limits applied: a Godlike has no helmet,
 * a unique item worn in one ring slot is not offered for the other, a two-handed main hand leaves
 * no off hand, and sets beyond the character's count have no items at all.
 */
export function itemsFor(c: Character, target: GearTarget): Item[] {
  if (isWeaponTarget(target)) {
    const { set, hand } = target;
    if (!Number.isInteger(set) || set < 0 || set >= weaponSetCount(c)) return [];
    const worn = c.gear.sets[set];
    if (!worn) return [];
    if (hand === 'main') return itemsInSlots(['weapon1h', 'weapon2h'], c, 'ring1');
    if (itemById(worn.main)?.slot === 'weapon2h') return [];
    return itemsInSlots(['weapon1h', 'shield'], c, 'ring1');
  }

  if (target === 'head') {
    const race = DATA.races.find((entry) => entry.id === c.raceId);
    if (race?.group === 'Godlike') return [];
    return itemsInSlots(['head'], c, 'head');
  }
  if (target === 'ring1' || target === 'ring2') return itemsInSlots(['ring'], c, target);
  if (target === 'neck') return itemsInSlots(['neck'], c, 'neck');
  if (target === 'armor') return itemsInSlots(['armor'], c, 'armor');
  if (target === 'hands') return itemsInSlots(['hands'], c, 'hands');
  if (target === 'feet') return itemsInSlots(['feet'], c, 'feet');
  return itemsInSlots(['waist'], c, 'waist');
}

/** The item worn in a target, or undefined when the target is empty or not usable yet. */
export function itemAt(c: Character, target: GearTarget): Item | undefined {
  if (isWeaponTarget(target)) return itemById(c.gear.sets[target.set]?.[target.hand] ?? null);
  return itemById(c.gear.body[target]);
}

/**
 * Writes one item into a target and applies the side effects the rules demand: a two-handed weapon
 * in the main hand empties that set's off hand. A target the character may not use is left alone.
 */
export function setGear(c: Character, target: GearTarget, itemId: number | null): Gear {
  const gear: Gear = {
    body: { ...c.gear.body },
    sets: c.gear.sets.map((set) => ({ ...set })),
  };
  if (itemId !== null) {
    const allowed = itemsFor(c, target).some((item) => item.id === itemId);
    if (!allowed) return c.gear;
  }

  if (isWeaponTarget(target)) {
    const set = gear.sets[target.set];
    if (!set) return c.gear;
    set[target.hand] = itemId;
    if (target.hand === 'main' && itemId !== null && itemById(itemId)?.slot === 'weapon2h') set.off = null;
    return gear;
  }

  gear.body[target] = itemId;
  return gear;
}
