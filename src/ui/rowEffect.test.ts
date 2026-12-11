import { describe, expect, test } from 'vitest';
import { rowEffect } from './rowEffect';

describe('rowEffect', () => {
  test('joins the bonus lines the detail panel shows for a race', () => {
    expect(rowEffect(['Fighting Spirit', '+1 Might', '+1 Resolve'])).toBe('+1 Might, +1 Resolve');
  });

  test('uses the bonus line for a culture', () => {
    expect(rowEffect(['+1 Resolve'])).toBe('+1 Resolve');
  });

  test('uses the skill bonus line for a background', () => {
    expect(rowEffect(['+2 Lore'])).toBe('+2 Lore');
  });

  test('joins only the skill bonuses for a class and skips its stats', () => {
    expect(
      rowEffect([
        'Endurance per level: 16',
        'Health multiplier: 4',
        'Accuracy: 25',
        'Deflection: 15',
        '+2 Athletics',
        '+1 Survival',
      ]),
    ).toBe('+2 Athletics, +1 Survival');
  });

  test('falls back to the first line when there is no bonus, then to nothing', () => {
    expect(rowEffect(['Distant Advantage', 'No bonus line'])).toBe('Distant Advantage');
    expect(rowEffect([])).toBeNull();
  });
});
