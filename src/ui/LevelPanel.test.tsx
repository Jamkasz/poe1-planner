// @vitest-environment jsdom
import { fireEvent, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, test } from 'vitest';
import { DATA, byName } from '../data';
import App from './App';

function setup() {
  const user = userEvent.setup();
  render(<App />);
  return user;
}

function levelsPanel() {
  return screen.getByRole('region', { name: 'Levels' });
}

async function chooseClass(user: ReturnType<typeof userEvent.setup>, name: RegExp) {
  await user.click(screen.getByLabelText('Class'));
  await user.click(screen.getByRole('option', { name }));
}

function rowFor(buttonName: string): HTMLElement {
  const row = screen.getByRole('button', { name: buttonName }).closest('li');
  if (!row) throw new Error('no row for ' + buttonName);
  return row as HTMLElement;
}

describe('LevelPanel', () => {
  test("level 1 shows 'Skill points are gained from level 2.'", () => {
    setup();

    expect(screen.getByText('Skill points are gained from level 2.')).toBeInTheDocument();
  });

  test("at level 2 raising Athletics three times leaves 'points: 0' and disables every increase button", async () => {
    const user = setup();
    await user.click(screen.getByRole('button', { name: '2' }));

    for (let i = 0; i < 3; i += 1) {
      await user.click(screen.getByRole('button', { name: 'Increase Athletics' }));
    }

    expect(screen.getByText('points: 0')).toBeInTheDocument();
    const panel = within(levelsPanel());
    for (const button of panel.getAllByRole('button', { name: /^Increase / })) {
      expect(button).toBeDisabled();
    }
  });

  test("selecting level 4 changes a new Barbarian's endurance from 48 to 96", async () => {
    const user = setup();

    expect(
      within(screen.getByRole('region', { name: 'Stats at level 1' })).getByText('48'),
    ).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: '4' }));

    expect(
      within(screen.getByRole('region', { name: 'Stats at level 4' })).getByText('96'),
    ).toBeInTheDocument();
  });

  test('the next arrow moves from level 1 to level 2 and is disabled at 16', async () => {
    const user = setup();
    const next = screen.getByRole('button', { name: 'Next level' });
    expect(screen.getByRole('button', { name: 'Previous level' })).toBeDisabled();

    await user.click(next);
    expect(within(levelsPanel()).getByRole('heading', { name: 'Level 2' })).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: '16' }));
    expect(next).toBeDisabled();
  });
});

describe('Ability and talent picks', () => {
  test("a new Barbarian at level 1 shows 'Abilities (1 to pick)', and 'Carnage' under Granted", () => {
    setup();

    expect(screen.getByRole('heading', { name: 'Abilities (1 to pick)' })).toBeInTheDocument();

    const granted = screen
      .getByRole('heading', { name: 'Granted at this level' })
      .closest('section');
    expect(granted).not.toBeNull();
    expect(within(granted as HTMLElement).getByText('Carnage')).toBeInTheDocument();
  });

  test('picking Frenzy changes the heading to (0 to pick) and disables the other pick buttons; unpicking re-enables them', async () => {
    const user = setup();

    await user.click(screen.getByRole('button', { name: 'Pick Frenzy' }));

    expect(screen.getByRole('heading', { name: 'Abilities (0 to pick)' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Pick Barbaric Yell' })).toBeDisabled();

    await user.click(screen.getByRole('button', { name: 'Unpick Frenzy' }));

    expect(screen.getByRole('heading', { name: 'Abilities (1 to pick)' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Pick Barbaric Yell' })).toBeEnabled();
  });

  test('at level 2 the Talents section is shown and Abilities is not', async () => {
    const user = setup();

    await user.click(screen.getByRole('button', { name: '2' }));

    expect(screen.getByRole('heading', { name: 'Talents (1 to pick)' })).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: /Abilities/ })).not.toBeInTheDocument();
    // Carnage is a lone level 1 grant, so level 2 shows no Granted section at all.
    expect(screen.queryByRole('heading', { name: 'Granted at this level' })).not.toBeInTheDocument();
  });

  test('a druid at level 16 keeps the tier 8 grants it received at 15', async () => {
    const user = setup();
    await chooseClass(user, /Druid/);
    await user.click(screen.getByRole('button', { name: '15' }));

    const granted = () =>
      screen.getByRole('heading', { name: 'Granted at this level' }).closest('section') as HTMLElement;
    expect(within(granted()).getByText('Fire Stag')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: '16' }));

    // Level 16 adds nothing of its own, so the tier 8 set keeps showing there.
    expect(within(granted()).getByText('Fire Stag')).toBeInTheDocument();
    expect(within(granted()).queryByText('Call to the Primordials')).not.toBeInTheDocument();
  });

  test('focusing a row shows its name and description in the detail panel', () => {
    setup();
    const row = rowFor('Pick Frenzy');
    const description = byName(DATA.abilities, 'Frenzy').description;

    fireEvent.focus(row);

    const details = screen.getByRole('region', { name: 'Details' });
    expect(within(details).getByRole('heading', { name: 'Frenzy' })).toBeInTheDocument();
    expect(within(details).getByText(description)).toBeInTheDocument();
  });

  test('clicking a row sets aria-expanded on it and renders its description inside the li.inline that follows it', () => {
    setup();
    const row = rowFor('Pick Frenzy');
    const description = byName(DATA.abilities, 'Frenzy').description;

    fireEvent.click(row);

    expect(row).toHaveAttribute('aria-expanded', 'true');
    const inline = row.nextElementSibling as HTMLElement;
    expect(inline).toHaveClass('inline');
    expect(within(inline).getByText(description)).toBeInTheDocument();
  });

  test('the description is plain text', async () => {
    const user = setup();
    await chooseClass(user, /Paladin/);
    const layOnHands = byName(DATA.abilities, 'Lay on Hands');

    fireEvent.click(rowFor('Pick Lay on Hands'));

    const inline = rowFor('Pick Lay on Hands').nextElementSibling as HTMLElement;
    expect(within(inline).getByText(layOnHands.description)).toBeInTheDocument();
  });

  test("unpicking Lay on Hands after picking Greater Lay on Hands shows 'Removed: Level 2 Greater Lay on Hands'", async () => {
    const user = setup();
    await chooseClass(user, /Paladin/);

    await user.click(screen.getByRole('button', { name: 'Pick Lay on Hands' }));
    await user.click(screen.getByRole('button', { name: '2' }));
    await user.click(screen.getByRole('button', { name: 'Pick Greater Lay on Hands' }));
    await user.click(screen.getByRole('button', { name: '1' }));
    await user.click(screen.getByRole('button', { name: 'Unpick Lay on Hands' }));

    expect(screen.getByRole('status')).toHaveTextContent(
      'Removed: Level 2 Greater Lay on Hands',
    );
  });

  test('changing class with a pick asks for confirmation; Cancel keeps the class', async () => {
    const user = setup();

    await user.click(screen.getByRole('button', { name: 'Pick Frenzy' }));
    await chooseClass(user, /Fighter/);

    expect(screen.getByRole('heading', { name: 'Change class?' })).toBeInTheDocument();
    expect(
      screen.getByText('This removes every ability and talent you picked for this character.'),
    ).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Cancel' }));

    expect(screen.getByLabelText('Class')).toHaveTextContent('Barbarian');
  });

  test('Tab reaches a pick button and Space toggles it', async () => {
    const user = setup();

    const isPickButton = (element: Element | null) =>
      element instanceof HTMLButtonElement &&
      (element.getAttribute('aria-label') ?? '').startsWith('Pick ');

    let guard = 0;
    while (guard < 150 && !isPickButton(document.activeElement)) {
      await user.tab();
      guard += 1;
    }

    expect(isPickButton(document.activeElement)).toBe(true);

    await user.keyboard(' ');

    expect(screen.getByRole('heading', { name: 'Abilities (0 to pick)' })).toBeInTheDocument();
  });

  test('a druid at level 15 shows its tier 8 auto spells under Granted, and level 16 keeps that grant without repeating older ones', async () => {
    const user = setup();
    await chooseClass(user, /Druid/);
    await user.click(screen.getByRole('button', { name: '15' }));

    const granted = () =>
      (screen
        .queryByRole('heading', { name: 'Granted at this level' })
        ?.closest('section') ?? null) as HTMLElement | null;
    expect(granted()).not.toBeNull();
    expect(within(granted() as HTMLElement).getByText('Fire Stag')).toBeInTheDocument();
    expect(within(granted() as HTMLElement).queryByText('Call to the Primordials')).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: '16' }));

    expect(within(granted() as HTMLElement).getByText('Fire Stag')).toBeInTheDocument();
    expect(within(granted() as HTMLElement).queryByText('Call to the Primordials')).not.toBeInTheDocument();
    expect(within(granted() as HTMLElement).queryByText("Nature's Mark")).not.toBeInTheDocument();
  });

  test('a level 1 Druid grants only its own form effects and offers a one-of-ten spell pick, with no Spiritshift rows', async () => {
    const user = setup();
    await chooseClass(user, /Druid/);
    await user.click(screen.getByRole('combobox', { name: 'Spirit Form' }));
    await user.click(screen.getByRole('option', { name: /Bear/ }));

    expect(screen.getByRole('button', { name: '15' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Spells (1 to pick)' })).toBeInTheDocument();
    expect(screen.getAllByRole('button', { name: /^Pick / })).toHaveLength(10);

    const granted = () =>
      screen.getByRole('heading', { name: 'Granted at this level' }).closest('section') as HTMLElement;
    expect(within(granted()).getByText('Bear Terrifying Roar')).toBeInTheDocument();
    expect(within(granted()).queryByText(/^Spiritshift /)).not.toBeInTheDocument();
    expect(within(granted()).queryByText('Knock Down')).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Pick Sunbeam' }));
    expect(screen.getByRole('heading', { name: 'Spells (0 to pick)' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Pick Tanglefoot' })).toBeDisabled();
    // A pick stays highlighted in its own list and never appears under Granted.
    expect(screen.getByRole('button', { name: 'Unpick Sunbeam' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    expect(within(granted()).queryByText('Sunbeam')).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: '2' }));
    await user.click(screen.getByRole('button', { name: '1' }));
    expect(screen.getByRole('button', { name: 'Unpick Sunbeam' })).toBeInTheDocument();
  });

  test('a level 1 Druid switching form shows that form effects in Granted instead', async () => {
    const user = setup();
    await chooseClass(user, /Druid/);

    await user.click(screen.getByRole('combobox', { name: 'Spirit Form' }));
    await user.click(screen.getByRole('option', { name: /Wolf/ }));

    const granted = () =>
      screen.getByRole('heading', { name: 'Granted at this level' }).closest('section') as HTMLElement;
    expect(within(granted()).getByText('Knock Down')).toBeInTheDocument();
    expect(within(granted()).queryByText('Boar Regeneration')).not.toBeInTheDocument();
  });

  test('a level 1 Priest offers a one-of-nine spell pick and grants none of the first level spells', async () => {
    const user = setup();
    await chooseClass(user, /Priest/);

    // A priest only gets the first tiers while leveling: 9 pickable spells. Holy Radiance is the
    // class's own automatic ability, so it is the one row under Granted at level 1.
    expect(screen.getByRole('heading', { name: 'Spells (1 to pick)' })).toBeInTheDocument();
    expect(screen.getAllByRole('button', { name: /^Pick / })).toHaveLength(9);
    const granted = screen.getByRole('heading', { name: 'Granted at this level' }).closest('section');
    expect(granted).not.toBeNull();
    expect((granted as HTMLElement).textContent).toContain('Holy Radiance');
    for (const spell of ['Blessing', 'Halt', 'Withdraw', 'Armor of Faith']) {
      expect(within(granted as HTMLElement).queryByText(spell)).not.toBeInTheDocument();
    }
  });
});
