import { describe, expect, test } from 'vitest';
import { itemEffectLines } from './gearView';

describe('itemEffectLines', () => {
  test.each([
    [['Of Resolve 3'], ['+3 Resolve']],
    [['Of Constitution 2 Of Resolve 1'], ['+2 Constitution', '+1 Resolve']],
    [['Deflection +12'], ['+12 Deflection']],
    [['Of Deflection 9'], ['+9 Deflection']],
    [['Of Fortitude 9 Of Reflex 9 Of Will 9'], ['+9 Fortitude', '+9 Reflex', '+9 Will']],
  ])('translates %j', (input, expected) => expect(itemEffectLines(input)).toEqual(expected));

  test('keeps text-only line and marks it as not counted', () => {
    expect(itemEffectLines(['Max Endurance Bonus'])).toEqual(['Max Endurance Bonus (effect text only, not counted in sheet totals)']);
  });

  test('shows translated and text-only lines together', () => {
    expect(itemEffectLines(['Of Resolve 3', 'Spellbind'])).toEqual([
      '+3 Resolve', 'Spellbind (effect text only, not counted in sheet totals)',
    ]);
  });
});
