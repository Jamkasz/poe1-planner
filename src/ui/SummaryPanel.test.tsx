// @vitest-environment jsdom
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, test } from 'vitest';
import { DATA } from '../data';
import App from './App';

function fakeMatchMedia(matchesPhone: boolean) {
  const original = window.matchMedia;
  Object.defineProperty(window, 'matchMedia', {
    configurable: true,
    value: (query: string) => ({
      matches: matchesPhone && query === '(max-width: 720px)',
      media: query,
      onchange: null,
      addListener: () => {},
      removeListener: () => {},
      addEventListener: () => {},
      removeEventListener: () => {},
      dispatchEvent: () => false,
    }),
  });
  return () => {
    if (original) Object.defineProperty(window, 'matchMedia', { value: original, configurable: true });
    else Object.defineProperty(window, 'matchMedia', { value: undefined, configurable: true });
  };
}

function setup() {
  const user = userEvent.setup();
  render(<App />);
  return user;
}

function summary() {
  return screen.getByRole('region', { name: 'Build summary' });
}

function row(number: number) {
  // Rows are in level order, so the nth button of the summary is level n.
  return within(summary()).getAllByRole('button')[number - 1]!;
}

async function chooseClass(user: ReturnType<typeof userEvent.setup>, name: RegExp) {
  await user.click(screen.getByLabelText('Class'));
  await user.click(screen.getByRole('option', { name }));
}

function stripButton(level: number) {
  const group = screen.getByRole('group', { name: 'Choose a level' });
  return within(group)
    .getAllByRole('button')
    .find((button) => button.textContent?.trim() === String(level))!;
}

describe('SummaryPanel', () => {
  test('on a phone there is exactly one summary, inside the Levels region after Notes', () => {
    const restore = fakeMatchMedia(true);
    try {
      setup();

      const regions = screen.getAllByRole('region', { name: 'Build summary' });
      expect(regions).toHaveLength(1);

      const levels = screen.getByRole('region', { name: 'Levels' });
      expect(levels.contains(regions[0]!)).toBe(true);

      const notes = screen.getByLabelText('Notes');
      // The summary follows the Notes block in the page order.
      expect(notes.compareDocumentPosition(regions[0]!) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
      expect(within(regions[0]!).getAllByRole('button')).toHaveLength(16);
    } finally {
      restore();
    }
  });

  test('on a desktop there is exactly one summary, outside the Levels region', () => {
    const restore = fakeMatchMedia(false);
    try {
      setup();

      const regions = screen.getAllByRole('region', { name: 'Build summary' });
      expect(regions).toHaveLength(1);

      const levels = screen.getByRole('region', { name: 'Levels' });
      expect(levels.contains(regions[0]!)).toBe(false);
      expect(within(regions[0]!).getAllByRole('button')).toHaveLength(16);
    } finally {
      restore();
    }
  });

  test('a Fighter with a level 5 pick shows no Abilities list at level 2', async () => {
    const user = setup();
    await chooseClass(user, /Fighter/);

    // Spend level 1's pick, take one at level 5, then come back to level 2, which offers none.
    await user.click(screen.getByRole('button', { name: 'Pick Disciplined Barrage' }));
    await user.click(stripButton(5));
    const level5 = within(screen.getByRole('region', { name: 'Levels' }))
      .getAllByRole('button', { name: /^Pick / })
      .find((button) => button.closest('section')?.querySelector('h3')?.textContent?.startsWith('Abilities'))!;
    await user.click(level5);
    await user.click(stripButton(2));

    expect(screen.queryByRole('heading', { name: /^Abilities/ })).not.toBeInTheDocument();
  });

  test('on a phone, a summary row scrolls the level page into view and keeps focus on the row', async () => {
    const restore = fakeMatchMedia(true);
    const scrolled: Element[] = [];
    const original = Element.prototype.scrollIntoView;
    Element.prototype.scrollIntoView = function scrollIntoView(this: Element) {
      scrolled.push(this);
    };
    try {
      const user = setup();

      await user.click(row(9));

      expect(scrolled).toHaveLength(1);
      expect(scrolled[0]).toBe(screen.getByRole('region', { name: 'Levels' }));
      expect(row(9)).toHaveFocus();
      expect(stripButton(9)).toHaveAttribute('aria-pressed', 'true');
    } finally {
      Element.prototype.scrollIntoView = original;
      restore();
    }
  });

  test('on a desktop, a summary row does not scroll the page', async () => {
    const restore = fakeMatchMedia(false);
    const scrolled: Element[] = [];
    const original = Element.prototype.scrollIntoView;
    Element.prototype.scrollIntoView = function scrollIntoView(this: Element) {
      scrolled.push(this);
    };
    try {
      const user = setup();

      await user.click(row(9));

      expect(scrolled).toHaveLength(0);
      expect(stripButton(9)).toHaveAttribute('aria-pressed', 'true');
    } finally {
      Element.prototype.scrollIntoView = original;
      restore();
    }
  });

  test('summary lists a pick under its level and clicking a row selects that level', async () => {
    const user = setup();
    await chooseClass(user, /Wizard/);

    // A wizard's level 1 pick list leads with these four spells.
    const spells = DATA.abilities.filter(
      (item) =>
        item.classId === DATA.classes.find((klass) => klass.key === 'wizard')!.id &&
        item.tier === 1 &&
        item.learn === 'pick',
    );
    const first = spells[0]!;
    await user.click(screen.getByRole('button', { name: `Pick ${first.name}` }));

    // The level 1 row names the pick with the singular class noun.
    // The visible text is the name: screen readers get the level number and every line.
    expect(row(1)).toHaveAccessibleName(`Level 1, Spell: ${first.name}`);
    expect(row(1)).toHaveAttribute('aria-pressed', 'true');

    await user.click(stripButton(5));
    expect(row(5)).toHaveAttribute('aria-pressed', 'true');
    expect(row(1)).toHaveAttribute('aria-pressed', 'false');

    // Every row is a button, and clicking one selects that level and keeps focus on the row.
    await user.click(row(1));
    expect(stripButton(1)).toHaveAttribute('aria-pressed', 'true');
    expect(row(1)).toHaveFocus();
  });

  test('a skill raised at level 2 shows as Athletics +1', async () => {
    const user = setup();
    await user.click(stripButton(2));
    await user.click(screen.getByRole('button', { name: 'Increase Athletics' }));

    const lines = within(row(2))
      .getAllByText(/^[A-Z][^]*$/)
      .map((element) => element.textContent?.trim());
    expect(lines).toContain('Athletics +1');
    expect(within(row(2)).queryByText('-')).not.toBeInTheDocument();
  });

  test('two Athletics ranks at one level show as Athletics +2 once', async () => {
    const user = setup();
    await user.click(stripButton(2));
    await user.click(screen.getByRole('button', { name: 'Increase Athletics' }));
    await user.click(screen.getByRole('button', { name: 'Increase Athletics' }));

    const athletics = within(row(2))
      .getAllByText(/^Athletics/)
      .map((element) => element.textContent?.trim());
    expect(athletics).toEqual(['Athletics +2']);
  });

  test('an untouched level shows a dash and is still a working button', async () => {
    const user = setup();

    expect(within(row(9)).getByText('-')).toBeInTheDocument();

    await user.click(row(9));
    expect(stripButton(9)).toHaveAttribute('aria-pressed', 'true');
  });

  test('the level 1 row of a Barbarian lists its pick with the class noun', async () => {
    const user = setup();
    await user.click(screen.getByRole('button', { name: 'Pick Frenzy' }));

    expect(row(1)).toHaveAccessibleName('Level 1, Ability: Frenzy');
  });
});
