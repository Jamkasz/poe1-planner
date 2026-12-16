import { describe, expect, test } from 'vitest';
import { newCharacter } from '../rules/build';
import { attrInspectable, statInspectable } from './statInspect';

describe('statInspect', () => {
  test('Endurance uses spec wording and origin lines', () => {
    const c = { ...newCharacter(), classId: 1, attrs: { mig: 10, con: 14, dex: 10, per: 10, int: 10, res: 10 } };
    const item = statInspectable(c, 4, 'Endurance');
    expect(item.name).toBe('Endurance');
    expect(item.description).toContain('Fight stamina.');
    expect(item.description).toContain('Endurance comes back after combat, and healing restores it.');
    expect(item.lines).toEqual([
      'Current: 115',
      'From class: 16 per level x 6 (level 4 + 2)',
      'From Constitution: +20% (Constitution 14)',
    ]);
  });

  test('Health uses corrected resting wording and multiplier', () => {
    const c = { ...newCharacter(), classId: 1, attrs: { mig: 10, con: 14, dex: 10, per: 10, int: 10, res: 10 } };
    const item = statInspectable(c, 4, 'Health');
    expect(item.name).toBe('Health');
    expect(item.description).toContain('Rest restores Health, and a few abilities restore a little without resting.');
    expect(item.description).not.toContain('Only resting restores');
    expect(item.lines).toEqual(['Current: 691', 'Based on Endurance x class health multiplier (6)']);
  });

  test('Accuracy/Deflection/Fortitude/Reflex/Will show signed origin with full names', () => {
    // race 15 (Vessel, no bonus) + culture 999 (unknown, no bonus) => totals equal attrs.
    const c = { ...newCharacter(), raceId: 15, cultureId: 999, classId: 1, attrs: { mig: 15, con: 12, dex: 9, per: 12, int: 8, res: 11 } };
    expect(statInspectable(c, 4, 'Accuracy').lines).toEqual([
      'Current: 36', 'From class: 25', 'From level: +9', 'From Perception: +2 (Perception 12)',
    ]);
    expect(statInspectable(c, 4, 'Deflection').description).toBe(
      'Defense against direct melee and ranged attacks. Higher Deflection makes those attacks miss or graze more often.',
    );
    const def = statInspectable(c, 4, 'Deflection').lines;
    expect(def[1]).toBe('From class: 15');
    expect(def[2]).toBe('From level: +9');
    // Resolve line includes current total; value depends only on base attrs + bonuses.
    expect(def[3]).toMatch(/^From Resolve: [+-]\d+ \(Resolve \d+\)$/);
    expect(statInspectable(c, 4, 'Fortitude').description).toBe(
      'Defense against body attacks such as poison, disease and effects that weaken you. Higher Fortitude makes those attacks miss or graze more often.',
    );
    expect(statInspectable(c, 4, 'Fortitude').lines).toEqual([
      'Current: 43', 'Base: 20', 'From level: +9', 'From Might: +10 (Might 15)', 'From Constitution: +4 (Constitution 12)',
    ]);
    expect(statInspectable(c, 4, 'Reflex').lines).toEqual([
      'Current: 31', 'Base: 20', 'From level: +9', 'From Dexterity: -2 (Dexterity 9)', 'From Perception: +4 (Perception 12)',
    ]);
    const will = statInspectable(c, 4, 'Will').lines;
    expect(will[0]).toMatch(/^Current: \d+$/);
    expect(will[1]).toBe('Base: 20');
    expect(will[2]).toBe('From level: +9');
    expect(will[3]).toBe('From Intellect: -4 (Intellect 8)');
    expect(will[4]).toMatch(/^From Resolve: [+-]?\d+ \(Resolve \d+\)$/);
  });

  test('attribute inspect shows meaning, current effect, and total line', () => {
    const c = { ...newCharacter(), attrs: { mig: 12, con: 10, dex: 10, per: 10, int: 10, res: 10 } }; // human +1 mig => total 13
    const item = attrInspectable(c, 'mig');
    expect(item.name).toBe('Might');
    expect(item.description).toBe('Physical and spiritual strength.');
    expect(item.lines).toContain('+9% Damage and Healing');
    expect(item.lines[item.lines.length - 1]).toBe('Total 13 (base 12, bonus +1)');
  });

  test('attribute total with no bonus omits bonus part', () => {
    // Human gets +1 Might and +1 Resolve only, so Constitution has no bonus.
    const human = { ...newCharacter(), attrs: { mig: 10, con: 10, dex: 10, per: 10, int: 10, res: 10 } };
    const con = attrInspectable(human, 'con');
    expect(con.lines[con.lines.length - 1]).toBe('Total 10 (base 10)');
  });
});
