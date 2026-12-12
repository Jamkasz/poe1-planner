import { describe, expect, test } from 'vitest';
import { DATA } from '../data';
import type { Ability } from '../data/types';
import { SUB_DETAILS, displayName, subLines } from './spiritForm';

function byName(name: string): Ability {
  const ability = DATA.abilities.find((item) => item.name === name);
  if (!ability) throw new Error('ability not found: ' + name);
  return ability;
}

describe('displayName', () => {
  test('a druid form ability keeps its form word and drops the Druid prefix', () => {
    expect(displayName(byName('Druid Bear Terrifying Roar'))).toBe('Bear Terrifying Roar');
    expect(displayName(byName('Druid Stag Defenses'))).toBe('Stag Defenses');
    expect(displayName(byName('Cat Flurry Attack'))).toBe('Cat Flurry Attack');
    expect(displayName(byName('Knock Down'))).toBe('Knock Down');
  });

  test('every other ability keeps its wiki name, including the barbarian Carnage', () => {
    expect(displayName(byName('Carnage'))).toBe('Carnage');
    expect(displayName(byName('Frenzy'))).toBe('Frenzy');
    expect(displayName(byName('Sunbeam'))).toBe('Sunbeam');
  });
});

describe('subLines', () => {
  test('a deity shows its lore and its own tiered spell line', () => {
    const priest = DATA.classes.find((klass) => klass.key === 'priest');
    const berath = priest?.sub?.options.find((option) => option.name === 'Berath');
    expect(priest && berath).toBeTruthy();
    // A deity owns no automatic grants, so it has no line until its tiered spell at level 15.
    const lines = subLines(priest!, berath!);
    if (lines.length > 0) expect(lines[0]).toMatch(/^Grants Symbol of Berath: .* at level 15$/);
    expect(SUB_DETAILS.priest?.Berath?.wiki).toBe(
      'https://pillarsofeternity.fandom.com/wiki/Berath',
    );
  });

  test('every playable companion has a lore entry, a wiki page and its own icon', () => {
    const ranger = DATA.classes.find((klass) => klass.key === 'ranger');
    const playable = (ranger?.sub?.options ?? []).filter((option) => option.playable);
    expect(playable.map((option) => option.name)).toEqual([
      'Antelope',
      'Bear',
      'Boar',
      'Lion',
      'Stag',
      'Wolf',
    ]);
    // Every pet has its own file, so a companion wired to another one's art fails here.
    expect(new Set(playable.map((option) => option.icon)).size).toBe(playable.length);
    for (const option of playable) {
      expect(SUB_DETAILS.ranger?.[option.name]?.description.length, option.name).toBeGreaterThan(40);
      expect(SUB_DETAILS.ranger?.[option.name]?.wiki, option.name).toBe(
        'https://pillarsofeternity.fandom.com/wiki/' + option.name.replace(' ', '_') + '_Companion',
      );
      expect(option.icon, option.name).toMatch(/^pet-[a-z]+\.png$/);
    }
    // The unplayable Arctic Fox has no page on the wiki, so it gets neither art nor lore.
    expect(ranger?.sub?.options.find((option) => option.name === 'Arctic Fox')?.icon).toBeUndefined();
    expect(SUB_DETAILS.ranger?.['Arctic Fox']).toBeUndefined();
  });

  test('a companion shows its lore and one summon line, not a level grant', () => {
    const ranger = DATA.classes.find((klass) => klass.key === 'ranger');
    const wolf = ranger?.sub?.options.find((option) => option.name === 'Wolf');
    expect(ranger && wolf).toBeTruthy();
    // A new ranger starts on Antelope, the first playable option.
    expect(ranger?.sub?.options.find((option) => option.playable)?.name).toBe('Antelope');
    // Each pet has one level 1 ability, the summon itself, so the panel names it once.
    expect(subLines(ranger!, wolf!)).toEqual([
      'Grants Wolf Companion: Summon: Wolf Companion at level 1',
    ]);
  });

  test('every lore entry has a description and a wiki link, and no markup', () => {
    for (const [klassKey, entries] of Object.entries(SUB_DETAILS)) {
      for (const [name, entry] of Object.entries(entries)) {
        expect(entry.description.length, `${klassKey} ${name}`).toBeGreaterThan(40);
        expect(entry.wiki, `${klassKey} ${name}`).toMatch(
          /^https:\/\/pillarsofeternity\.fandom\.com\/wiki\/[A-Za-z0-9_.]+$/,
        );
        expect(entry.description, `${klassKey} ${name}`).not.toMatch(/\[\[|\{\{|\|link=|<\/?[a-z]/);
      }
    }
  });
});
