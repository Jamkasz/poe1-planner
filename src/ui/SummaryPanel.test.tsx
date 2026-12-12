// @vitest-environment jsdom
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, test } from 'vitest';
import { DATA } from '../data';
import App from './App';

function setup() {
  const user = userEvent.setup();
  render(<App />);
  return user;
}

function summary() {
  return screen.getByRole('region', { name: 'Build summary' });
}

function row(number: number) {
  return within(summary()).getByRole('button', { name: new RegExp(`^Level ${number}(,|$)`) });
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
