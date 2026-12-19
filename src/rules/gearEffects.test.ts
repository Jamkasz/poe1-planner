import { describe, it, expect } from 'vitest';
import { parseItemEffects, resolveWornGearEffects } from './gearEffects';

describe('parseItemEffects', () => {
  it('parses a single attribute bonus', () => {
    expect(parseItemEffects(['Of Resolve 3'])).toEqual({
      bonuses: [{ stat: 'res', value: 3, raw: 'Of Resolve 3' }],
      unparsed: [],
    });
  });

  it('parses multiple attribute bonuses on one line, including negative values', () => {
    expect(parseItemEffects(['Of Constitution 2 Of Resolve 1'])).toEqual({
      bonuses: [
        { stat: 'con', value: 2, raw: 'Of Constitution 2' },
        { stat: 'res', value: 1, raw: 'Of Resolve 1' },
      ],
      unparsed: [],
    });

    expect(parseItemEffects(['Of Resolve 2 Of Intellect -1'])).toEqual({
      bonuses: [
        { stat: 'res', value: 2, raw: 'Of Resolve 2' },
        { stat: 'int', value: -1, raw: 'Of Intellect -1' },
      ],
      unparsed: [],
    });
  });

  it('parses Deflection +N and Of Deflection N', () => {
    expect(parseItemEffects(['Deflection +12'])).toEqual({
      bonuses: [{ stat: 'deflection', value: 12, raw: 'Deflection +12' }],
      unparsed: [],
    });
    expect(parseItemEffects(['Of Deflection 9'])).toEqual({
      bonuses: [{ stat: 'deflection', value: 9, raw: 'Of Deflection 9' }],
      unparsed: [],
    });
  });

  it('parses combined Fortitude, Reflex, and Will lines', () => {
    expect(parseItemEffects(['Of Fortitude 9 Of Reflex 9 Of Will 9'])).toEqual({
      bonuses: [
        { stat: 'fortitude', value: 9, raw: 'Of Fortitude 9' },
        { stat: 'reflex', value: 9, raw: 'Of Reflex 9' },
        { stat: 'will', value: 9, raw: 'Of Will 9' },
      ],
      unparsed: [],
    });
  });

  it('keeps text-only lines in unparsed without guessing', () => {
    expect(parseItemEffects(['Max Endurance Bonus', 'Reflex Bonus'])).toEqual({
      bonuses: [],
      unparsed: ['Max Endurance Bonus', 'Reflex Bonus'],
    });
  });

  it('extracts numeric bonuses from mixed lines and preserves leftover text', () => {
    expect(
      parseItemEffects(['Of Dexterity 3 Of Reflex 5 Preservation']),
    ).toEqual({
      bonuses: [
        { stat: 'dex', value: 3, raw: 'Of Dexterity 3' },
        { stat: 'reflex', value: 5, raw: 'Of Reflex 5' },
      ],
      unparsed: ['Preservation'],
    });
  });
});

describe('resolveWornGearEffects', () => {
  it('returns an empty object when nothing is worn', () => {
    expect(resolveWornGearEffects([])).toEqual({});
  });

  it('applies highest-wins and records suppressed lower bonuses', () => {
    const resolved = resolveWornGearEffects([
      { name: 'Bracers of Enduring', effects: ['Of Resolve 1'] },
      { name: "Argwes Adra's Helm", effects: ['Of Resolve 3'] },
      { name: 'Ring of Small Resolve', effects: ['Of Resolve 2'] },
    ]);

    expect(resolved.res).toEqual({
      stat: 'res',
      value: 3,
      itemName: "Argwes Adra's Helm",
      suppressed: [
        { stat: 'res', value: 1, itemName: 'Bracers of Enduring' },
        { stat: 'res', value: 2, itemName: 'Ring of Small Resolve' },
      ],
    });
  });

  it('keeps the first item on a tie and marks the second as suppressed', () => {
    const resolved = resolveWornGearEffects([
      { name: 'First Helm', effects: ['Of Might 2'] },
      { name: 'Second Ring', effects: ['Of Might 2'] },
    ]);

    expect(resolved.mig).toEqual({
      stat: 'mig',
      value: 2,
      itemName: 'First Helm',
      suppressed: [{ stat: 'mig', value: 2, itemName: 'Second Ring' }],
    });
  });
});
