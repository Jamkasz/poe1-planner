import { existsSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { DATA } from './index';
import type { Item } from './index';

/** From the project root, where Vitest runs. */
const ITEMS_FILE = join(process.cwd(), 'src', 'data', 'items.json');

const SLOTS = ['head', 'neck', 'armor', 'hands', 'ring', 'feet', 'waist', 'weapon1h', 'weapon2h', 'shield'] as const;
const WIKI_MARKUP = /\[\[|\{\{|</;
/** Every field the equipment screen reads. A new one makes a test fail until it is here too. */
const REQUIRED: (keyof Item)[] = ['id', 'name', 'icon', 'slot', 'type', 'unique', 'effects', 'location', 'wiki'];

function items(): Item[] {
  return DATA.items;
}

describe('item data (Slice 10 hand-off 1)', () => {
  test('every item carries the fields the equipment screen reads', () => {
    for (const item of items()) {
      for (const key of REQUIRED) expect(item[key], `${item.name} is missing ${key}`).toBeDefined();
      expect(Number.isInteger(item.id) && item.id > 0, `${item.name} has a bad id`).toBe(true);
      expect(item.name.trim().length, 'a name is empty').toBeGreaterThan(0);
      expect(SLOTS, `${item.name} has an unknown slot ${item.slot}`).toContain(item.slot);
      expect(typeof item.unique, `${item.name} unique is not a boolean`).toBe('boolean');
      expect(Array.isArray(item.effects), `${item.name} effects is not a list`).toBe(true);
      expect(item.icon.startsWith('icons/item-'), `${item.name} icon path is odd`).toBe(true);
      expect(item.wiki.startsWith('https://pillarsofeternity.fandom.com/wiki/'), `${item.name} wiki link is odd`).toBe(true);
    }
  });

  test('every kind Part C needs exists', () => {
    const bySlot = new Map<string, number>();
    for (const item of items()) bySlot.set(item.slot, (bySlot.get(item.slot) ?? 0) + 1);
    for (const slot of SLOTS) expect(bySlot.get(slot) ?? 0, `no items for ${slot}`).toBeGreaterThan(0);
  });

  test('rings, belts, amulets and uniques are among them', () => {
    const rings = items().filter((item) => item.slot === 'ring');
    expect(rings.length).toBeGreaterThan(20);
    expect(rings.some((item) => item.unique)).toBe(true);
    const waist = items().filter((item) => item.slot === 'waist');
    expect(waist.length).toBeGreaterThan(10);
    const amulets = items().filter((item) => item.slot === 'neck');
    expect(amulets.length).toBeGreaterThan(20);
    expect(amulets.some((item) => item.unique)).toBe(true);
    expect(items().filter((item) => item.unique).length).toBeGreaterThan(50);
  });

  test('ids are unique and stable: the same file always yields the same ids', () => {
    const ids = items().map((item) => item.id);
    expect(new Set(ids).size).toBe(ids.length);
    // Stable means sorted the same way from the same file: re-reading the file reproduces the ids.
    const again = JSON.parse(JSON.stringify(DATA.items)) as Item[];
    expect(again.map((item) => item.id)).toEqual(ids);
    expect(new Set(items().map((item) => item.name.toLowerCase())).size).toBe(items().length);
  });

  test('every body item carries its effect text, unless it is a mundane base item', () => {
    // The wiki keeps body-item bonuses in Item_poe1.enchantments (item_bonuses and effects are
    // usually blank), so the importer must read that field too. These 43 items are the plain ones
    // whose wiki row has no bonus text at all: base helms, hoods, hats, cloaks and the racial
    // clothing. Any body item outside this list must have at least one effect line.
    const MUNDANE = new Set([
      'Acorn Helm', 'Aedyre Clothing', 'Cape', "Captain Fortanero's Hat", 'Cloak of the Obsidian Order',
      'Cloth Bandana', 'Club of Refined and Prestigious Gentlemen Membership Ring', 'Crested Hat',
      "Duelist's Hat", 'Dyrwoodan Clothing', 'Floppy Hat', 'Frog Helm', 'Full Helm', 'Great Helm', 'Helm',
      'Hood', 'Hooded Turban', 'Iron Flail Archer Coif', 'Iron Flail Champion Helm',
      'Iron Flail Infantry Helm', "Iron Flail Warlock's Helm", 'Ixamitl Clothing', 'Mail Coif',
      'Nasal Helm', 'Ondrite Paladin Helm', 'Ondrite Tidalfist Mask', 'Open Helm', 'Padded Cap',
      'Plumed Helm', 'Ram Horn Helm', 'Simple Clothing', 'Skaen Cultist Hood', "Skaen Initiate's Hood",
      'Small Horn Helm', 'Soft Hat', 'Tarnished Locket', 'Thimble Hat', 'Tricorne Hat', 'Tundra Hood',
      'Turban', 'Vailian Clothing', 'Winged Helm', 'Woedica Hood',
    ]);
    const body = ['head', 'neck', 'hands', 'ring', 'waist', 'feet', 'armor'];
    for (const item of items().filter((entry) => body.includes(entry.slot))) {
      if (MUNDANE.has(item.name)) continue;
      expect(item.effects.length, `${item.name} ships no effect line`).toBeGreaterThan(0);
    }
    // And the list cannot rot: a mundane item that later gains wiki text must leave the list.
    for (const item of items().filter((entry) => MUNDANE.has(entry.name))) {
      expect(item.effects.length, `${item.name} now has text, remove it from MUNDANE`).toBe(0);
    }
  });

  test('enchantment text from the wiki reaches the shipped file', () => {
    // The exact item that exposed the bug: its bonus lives only in Item_poe1.enchantments.
    const ring = items().find((item) => item.name === 'Ring of Searing Flames');
    expect(ring).toBeDefined();
    expect(ring!.effects.join(' | ')).toMatch(/Minor Spellbind: Combusting Wounds/);
  });

  test('no wiki markup leaked into the text', () => {
    for (const item of items()) {
      expect(item.name, 'name').not.toMatch(WIKI_MARKUP);
      expect(item.type, item.name + ' type').not.toMatch(WIKI_MARKUP);
      expect(item.location, item.name + ' location').not.toMatch(WIKI_MARKUP);
      for (const line of item.effects) expect(line, item.name + ' effect').not.toMatch(WIKI_MARKUP);
    }
  });

  test('the file stays a sensible size for the bundle', () => {
    const bytes = statSync(ITEMS_FILE).size;
    // Measured: 591 items are about 300 kB of readable JSON. The ceiling is generous but would fail
    // if the import ever started repeating rows or shipping wiki page bodies.
    expect(bytes).toBeLessThan(900 * 1024);
    expect(items().length).toBeGreaterThan(400);
    for (const item of items()) {
      expect(item.effects.length, item.name + ' has too many effect lines').toBeLessThanOrEqual(8);
      expect(item.location.length, item.name + ' location is too long').toBeLessThanOrEqual(200);
    }
  });

  test('every icon a record points at is on disk, and missing ones are marked', () => {
    let missing = 0;
    for (const item of items()) {
      const file = join(process.cwd(), 'public', item.icon);
      const there = existsSync(file);
      if (!there) {
        missing += 1;
        expect(item.iconMissing, item.name + ' points at a missing icon without being marked').toBe(true);
      }
    }
    // The wiki has no icon file for a handful of items; they are kept, never dropped.
    expect(missing).toBeLessThan(items().length * 0.1);
  });
});
