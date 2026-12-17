// @vitest-environment jsdom
import { fireEvent, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, test } from 'vitest';
import { DATA, byName } from '../data';
import { newCharacter } from '../rules/build';
import type { State } from '../rules/reducer';
import { initialState } from '../rules/reducer';
import App from './App';
import LevelPanel from './LevelPanel';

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

function chanterInvocations() {
  const chanterId = DATA.classes.find((klass) => klass.key === 'chanter')!.id;
  return DATA.abilities.filter(
    (item) => item.classId === chanterId && item.kind === 'invocation' && item.learn === 'pick',
  );
}

function chanterPhrases() {
  const chanterId = DATA.classes.find((klass) => klass.key === 'chanter')!.id;
  return DATA.abilities.filter(
    (item) => item.classId === chanterId && item.kind === 'phrase' && item.tier === 1 && item.learn === 'pick',
  );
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

  test('a Wizard at level 1 shows Spells (4 to pick)', async () => {
    const user = setup();
    await chooseClass(user, /Wizard/);

    expect(screen.getByRole('heading', { name: 'Spells (4 to pick)' })).toBeInTheDocument();
    // A wizard's one automatic spell, Arcane Assault, reads under Granted.
    const granted = screen.getByRole('heading', { name: 'Granted at this level' }).closest('section');
    expect(granted).not.toBeNull();
    expect(within(granted as HTMLElement).getByText('Arcane Assault')).toBeInTheDocument();
    const firstTier = DATA.abilities.filter(
      (item) =>
        item.classId === DATA.classes.find((klass) => klass.key === 'wizard')!.id &&
        item.tier === 1 &&
        item.learn === 'pick',
    );
    const panel = within(levelsPanel());
    for (const spell of firstTier) {
      expect(panel.getAllByRole('button', { name: `Pick ${spell.name}` }).length).toBeGreaterThan(0);
    }
  });

  test('a Cipher at level 1 shows Powers (2 to pick), not Spells', async () => {
    const user = setup();
    await chooseClass(user, /Cipher/);

    expect(screen.getByRole('heading', { name: 'Powers (2 to pick)' })).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: /Spells/ })).not.toBeInTheDocument();
  });

  test('a Chanter at level 1 shows both Invocations and Phrases, in that order', async () => {
    const user = setup();
    await chooseClass(user, /Chanter/);

    const headings = within(levelsPanel())
      .getAllByRole('heading')
      .map((heading) => heading.textContent?.trim());
    const invocations = headings.indexOf('Invocations (1 to pick)');
    const phrases = headings.indexOf('Phrases (2 to pick)');
    expect(invocations).toBeGreaterThan(-1);
    expect(phrases).toBe(invocations + 1);
    // A chanter at level 1 has no talent to pick, so no Talents heading follows.
    expect(headings.some((text) => text?.startsWith('Talents'))).toBe(false);
  });

  test('a Fighter at level 1 still shows only Abilities with its grant under Granted', async () => {
    const user = setup();
    await chooseClass(user, /Fighter/);

    const panel = within(levelsPanel());
    expect(panel.getByRole('heading', { name: 'Abilities (1 to pick)' })).toBeInTheDocument();
    expect(panel.queryByRole('heading', { name: /Phrases/ })).not.toBeInTheDocument();

    // The level's own pick, then the spent list: it must stay on screen so it can be unpicked.
    await user.click(screen.getByRole('button', { name: 'Pick Disciplined Barrage' }));
    expect(panel.getByRole('heading', { name: 'Abilities (0 to pick)' })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Unpick Disciplined Barrage' }));
    expect(panel.getByRole('heading', { name: 'Abilities (1 to pick)' })).toBeInTheDocument();

    const granted = panel.getByRole('heading', { name: 'Granted at this level' }).closest('section') as HTMLElement;
    expect(within(granted).getAllByRole('listitem').length).toBeGreaterThan(0);
  });

  test('a Druid at level 3 shows a Granted section with at least 9 entries and no pick buttons', async () => {
    const user = setup();
    await chooseClass(user, /Druid/);
    await user.click(screen.getByRole('button', { name: '3' }));

    const panel = within(levelsPanel());
    const granted = panel.getByRole('heading', { name: 'Granted at this level' }).closest('section') as HTMLElement;
    expect(within(granted).getAllByRole('listitem').length).toBeGreaterThanOrEqual(9);
    expect(within(granted).queryByRole('button', { name: /^(Pick|Unpick) / })).not.toBeInTheDocument();
    // Level 3 is odd, so a druid has no pick list of its own.
    expect(panel.queryByRole('heading', { name: /^Spells/ })).not.toBeInTheDocument();
  });

  test('spending every phrase at level 1 turns the heading to (0 to pick) and disables the rest', async () => {
    const user = setup();
    await chooseClass(user, /Chanter/);

    const phrases = DATA.abilities.filter(
      (item) =>
        item.classId === DATA.classes.find((klass) => klass.key === 'chanter')!.id &&
        item.kind === 'phrase' &&
        item.tier === 1,
    );
    const [first, second, third] = phrases;
    await user.click(screen.getByRole('button', { name: `Pick ${first!.name}` }));
    await user.click(screen.getByRole('button', { name: `Pick ${second!.name}` }));

    expect(screen.getByRole('heading', { name: 'Phrases (0 to pick)' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: `Unpick ${first!.name}` })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: `Pick ${third!.name}` })).toBeDisabled();
  });

  test('a chanter at level 2 who picks its one invocation still reads Invocations (0 to pick) and can unpick', async () => {
    const user = setup();
    await chooseClass(user, /Chanter/);

    // A chanter picks an invocation at level 1; picking that one frees level 2's single pick.
    const invocation = chanterInvocations()[0]!;
    await user.click(screen.getByRole('button', { name: '2' }));
    const pickName = `Pick ${invocation.name}`;
    expect(
      screen.getByRole('button', { name: pickName }).closest('section')?.querySelector('h3')?.textContent,
    ).toBe('Invocations (1 to pick)');

    await user.click(screen.getByRole('button', { name: pickName }));

    expect(screen.getByRole('heading', { name: 'Invocations (0 to pick)' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: `Unpick ${invocation.name}` })).toBeInTheDocument();
  });

  test('a chanter who spent every phrase keeps the Phrases list and can still unpick', async () => {
    const user = setup();
    await chooseClass(user, /Chanter/);

    const [first, second] = chanterPhrases();
    await user.click(screen.getByRole('button', { name: `Pick ${first!.name}` }));
    await user.click(screen.getByRole('button', { name: `Pick ${second!.name}` }));

    expect(screen.getByRole('heading', { name: 'Phrases (0 to pick)' })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: `Unpick ${first!.name}` }));

    expect(screen.getByRole('heading', { name: 'Phrases (1 to pick)' })).toBeInTheDocument();
  });

  test('a druid level 1 list turns spent and keeps its Unpick, with the other spells disabled', async () => {
    const user = setup();
    await chooseClass(user, /Druid/);

    const [first, second] = DATA.abilities.filter(
      (item) =>
        item.classId === DATA.classes.find((klass) => klass.key === 'druid')!.id &&
        item.kind === 'spell' &&
        item.tier === 1,
    );
    await user.click(screen.getByRole('button', { name: `Pick ${first!.name}` }));

    // The level 1 quota is 1, so the list is spent: it keeps its heading, the Unpick, and the
    // other spells disabled, exactly as a finished list should read.
    expect(screen.getByRole('heading', { name: 'Spells (0 to pick)' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: `Pick ${second!.name}` })).toBeDisabled();

    await user.click(screen.getByRole('button', { name: `Unpick ${first!.name}` }));
    expect(screen.getByRole('heading', { name: 'Spells (1 to pick)' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: `Pick ${second!.name}` })).toBeEnabled();
  });

  test('the level-strip dot counts phrases: it shows with a phrase left and goes once every pick is spent', async () => {
    const user = setup();
    await chooseClass(user, /Chanter/);

    const strip = within(levelsPanel()).getByRole('group', { name: 'Choose a level' });
    const dotOn = (level: number) =>
      within(strip).getByRole('button', { name: String(level) }).querySelector('.dot') !== null;

    expect(dotOn(1)).toBe(true);

    await user.click(screen.getByRole('button', { name: `Pick ${chanterInvocations()[0]!.name}` }));
    // The invocation is spent, both phrases are not, so the level is not finished.
    expect(dotOn(1)).toBe(true);

    const [first, second] = chanterPhrases();
    await user.click(screen.getByRole('button', { name: `Pick ${first!.name}` }));
    expect(dotOn(1)).toBe(true);
    await user.click(screen.getByRole('button', { name: `Pick ${second!.name}` }));

    expect(dotOn(1)).toBe(false);
  });

  test('two level pages on one build draw only one Notes box', () => {
    const base = initialState();
    const first = base.build.slots[0]!;
    const second = newCharacter('Second');
    // Two pages of the same build with a different active slot each, so the pages really differ.
    // Only the page whose build.active names its own character may own the one note.
    const buildFor = (active: number) => ({
      ...base.build,
      active: active + 1,
      slots: [first, second, null, null, null, null],
    });
    const stateFor = (active: number): State => ({ ...base, build: buildFor(active) });
    const noop = () => {};
    const inspectable = () => ({ icon: '', name: '', lines: [], description: '', wiki: null });
    const page = (className: string, active: number, ownsNotes: boolean) => (
      <div className={className}>
        <LevelPanel
          state={stateFor(active)}
          dispatch={noop}
          onInspect={noop}
          abilityToInspectable={inspectable}
          talentToInspectable={inspectable}
          ownsNotes={ownsNotes}
        />
      </div>
    );

    render(
      <>
        {page('a', 0, true)}
        {page('b', 1, false)}
      </>,
    );

    // Both pages really drew. Counting by label would miss a duplicate: two boxes sharing one id
    // still resolve the same label, so count the boxes themselves.
    expect(document.querySelectorAll('.a [aria-label="Levels"]')).toHaveLength(1);
    expect(document.querySelectorAll('.b [aria-label="Levels"]')).toHaveLength(1);

    const boxes = document.querySelectorAll('textarea#character-notes');
    expect(boxes).toHaveLength(1);
  });

  test('the notes counter reads 0/500 when empty and counts as you type', async () => {
    const user = setup();

    const field = screen.getByLabelText('Notes');
    expect(field).toHaveValue('');
    expect(screen.getByText('0/500')).toBeInTheDocument();

    await user.type(field, 'hello');
    expect(screen.getByText('5/500')).toBeInTheDocument();
  });

  test('a pasted note is cut at 500 characters', async () => {
    const user = setup();

    const field = screen.getByLabelText('Notes');
    await user.click(field);
    await user.paste('x'.repeat(510));

    expect(field).toHaveValue('x'.repeat(500));
    expect(screen.getByText('500/500')).toBeInTheDocument();
  });

  test('one note shows on every level of the same character', async () => {
    const user = setup();

    await user.click(screen.getByRole('button', { name: '2' }));
    await user.type(screen.getByLabelText('Notes'), 'At level 2');
    await user.click(screen.getByRole('button', { name: '9' }));

    expect(screen.getByLabelText('Notes')).toHaveValue('At level 2');
  });


  test('focusing a row shows its name and description in the detail panel', () => {
    setup();
    const row = rowFor('Pick Frenzy');
    const description = byName(DATA.abilities, 'Frenzy').description;

    fireEvent.focus(row);

    const details = screen.getByRole('complementary', { name: 'Information' });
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

  test('Tab reaches a phrase pick button and Space toggles it', async () => {
    const user = setup();
    await chooseClass(user, /Chanter/);

    const isPhraseButton = (element: Element | null) =>
      element instanceof HTMLButtonElement &&
      (element.getAttribute('aria-label') ?? '').startsWith('Pick ') &&
      element.closest('section')?.querySelector('h3')?.textContent?.startsWith('Phrases') === true;

    let guard = 0;
    while (guard < 400 && !isPhraseButton(document.activeElement)) {
      await user.tab();
      guard += 1;
    }

    expect(isPhraseButton(document.activeElement)).toBe(true);

    await user.keyboard(' ');

    expect(screen.getByRole('heading', { name: 'Phrases (1 to pick)' })).toBeInTheDocument();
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
