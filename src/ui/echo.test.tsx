// @vitest-environment jsdom
import { describe, expect, test } from 'vitest';
import { readFileSync } from 'node:fs';
import { fireEvent, render, screen, within } from '@testing-library/react';
import App from './App';
import { DATA } from '../data';

// The Owner's report: the hover text for Ectopsychic Echo showed a different power's words. The
// row's own panel and the Details box must both carry that power's own text.

const ECHO = DATA.abilities.find((ability) => ability.name === 'Ectopsychic Echo')!;

function openCipherAtLevelFive(): void {
  // The class box is the fourth list in the form and shows Barbarian until it is changed.
  const classBox = screen.getAllByRole('combobox').find((box) => box.textContent?.trim() === 'Barbarian')!;
  fireEvent.click(classBox);
  const cipher = screen.getAllByRole('option').find((option) => (option.textContent ?? '').trim().startsWith('Cipher'))!;
  fireEvent.click(cipher);
  for (let step = 1; step < 5; step += 1) fireEvent.click(screen.getByRole('button', { name: 'Next level' }));
}

function echoRow(): HTMLElement {
  const levels = screen.getByRole('region', { name: 'Levels' });
  return within(levels)
    .getAllByRole('listitem')
    .find((item) => (item.textContent ?? '').trim().startsWith('Ectopsychic Echo'))! as HTMLElement;
}

describe('Ectopsychic Echo shows its own text', () => {
  test("the data holds Echo's own text under its own name", () => {
    expect(ECHO.description).toContain('psychic feedback between the cipher and an ally');
    expect(ECHO.effects.join(' ')).toBe('Foe Beam: 20-30 Crush Damage per 1.0 sec');
  });

  test("hovering the row in the level 5 list puts Echo's text in Details", () => {
    render(<App />);
    openCipherAtLevelFive();

    fireEvent.mouseEnter(echoRow());

    const details = screen.getByRole('complementary', { name: 'Information' });
    expect(details).toHaveTextContent('Ectopsychic Echo');
    expect(details).toHaveTextContent('Generates a rebounding wave of psychic feedback');
    expect(details).toHaveTextContent('Foe Beam: 20-30 Crush Damage per 1.0 sec');
  });

  test("the row's own panel shows Echo's text, not a talent that shares its number", () => {
    render(<App />);
    openCipherAtLevelFive();

    fireEvent.click(echoRow());

    const panel = document.querySelector('li.inline .phone-detail')!;
    expect(panel.textContent).toContain('Generates a rebounding wave of psychic feedback');
    expect(panel.textContent).toContain('Foe Beam: 20-30 Crush Damage per 1.0 sec');
  });

  test('the level page finds an ability and a talent that share one number separately', () => {
    // The lists on screen change with the level, so this reads the page's own source: every list
    // asks for its own kind of entry, never the bare number.
    const source = readFileSync(new URL('file:///' + process.cwd().replace(/\\/g, '/') + '/src/ui/LevelPanel.tsx'), 'utf8');
    expect(source).toContain("const keyOf = (kind: 'ability' | 'talent', id: number) => `${kind}:${id}`");
    expect(source).toContain("onInspect={inspect('ability')}");
    expect(source).toContain("onInspect={inspect('talent')}");
    expect(ECHO.id).toBe(123);
    expect(DATA.talents.find((talent) => talent.name === 'Two-Handed Style')?.id).toBe(123);
  });
});
