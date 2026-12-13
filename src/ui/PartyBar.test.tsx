// @vitest-environment jsdom
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, test } from 'vitest';
import { DATA } from '../data';
import { initialState, reducer } from '../rules/reducer';
import type { State } from '../rules/reducer';
import App from './App';
import PartyBar from './PartyBar';

const ALOTH = 1;
const EDER = 2;
const KANA = 4;

function open() {
  return userEvent.setup();
}

async function party() {
  const user = open();
  render(<App />);
  await user.click(screen.getByRole('button', { name: 'Party' }));
  return user;
}

beforeEach(() => {
  localStorage.clear();
});

describe('PartyBar', () => {
  test('party mode shows six slots and the Watcher caption is not a button', async () => {
    await party();

    const list = screen.getByRole('list', { name: 'Party slots' });
    expect(within(list).getAllByRole('listitem')).toHaveLength(6);

    const caption = screen.getByText('Watcher', { selector: '.pwatcher' });
    expect(caption.closest('button')).toBeNull();
    expect(screen.getByText('Watcher', { selector: '.pname' })).toBeInTheDocument();
  });

  test('an empty slot is not a button', async () => {
    await party();

    const empties = screen.getAllByText('Empty', { selector: '.pslot .pname' });
    expect(empties.length).toBeGreaterThan(0);
    for (const empty of empties) expect(empty.closest('button')).toBeNull();
  });

  test('slots 2 to 6 each have a labelled character select', async () => {
    await party();

    for (let slot = 2; slot <= 6; slot += 1) {
      expect(screen.getByLabelText(`Slot ${slot} character`)).toBeInTheDocument();
    }
  });

  test('a companion held by another slot is left out of the other selects', async () => {
    const user = await party();

    await user.selectOptions(screen.getByLabelText('Slot 2 character'), `c${EDER}`);

    const slot2 = screen.getByLabelText('Slot 2 character');
    const slot3 = screen.getByLabelText('Slot 3 character');
    expect(within(slot2).getByRole('option', { name: 'Edér' })).toBeInTheDocument();
    expect(within(slot3).queryByRole('option', { name: 'Edér' })).toBeNull();
  });

  test('a slot holding a custom adventurer reads "Custom adventurer"', async () => {
    const user = await party();

    const slot2 = screen.getByLabelText('Slot 2 character');
    await user.selectOptions(slot2, 'custom');

    expect(slot2).toHaveValue('custom');
    expect(screen.getByText('Adventurer 2', { selector: '.pname' })).toBeInTheDocument();
  });

  test('single mode offers Watcher and the companions, without Empty or Custom adventurer', () => {
    render(<App />);

    const select = screen.getByLabelText('Character');
    const names = within(select)
      .getAllByRole('option')
      .map((option) => option.textContent);

    expect(names).toEqual(['Watcher', ...DATA.companions.map((companion) => companion.name)]);
    expect(within(select).queryByRole('option', { name: 'Empty' })).toBeNull();
    expect(within(select).queryByRole('option', { name: 'Custom adventurer' })).toBeNull();
  });

  test('a slot shows its furthest planned level and class, not a fixed 16', () => {
    let state: State = initialState();
    state = reducer(state, { type: 'setMode', mode: 'party' });
    state = reducer(state, { type: 'setSlot', slot: 2, content: { companionId: ALOTH } });
    state = reducer(state, { type: 'setSlot', slot: 3, content: { companionId: KANA } });
    state = reducer(state, { type: 'selectSlot', slot: 2 });
    state = reducer(state, { type: 'selectLevel', level: 3 });
    state = reducer(state, { type: 'changeSkill', key: 'lore', delta: 1 });

    render(<PartyBar state={state} dispatch={() => {}} />);

    expect(screen.getByRole('button', { name: 'Aloth, Level 3 Wizard' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Kana Rua, Level 1 Chanter' })).toBeInTheDocument();
  });

  test('the mode toggle marks the pressed button and stays usable', async () => {
    const user = open();
    render(<App />);

    const single = screen.getByRole('button', { name: 'Single' });
    expect(single).toHaveAttribute('aria-pressed', 'true');
    await user.click(single);
    expect(screen.getByLabelText('Character')).toBeInTheDocument();

    const partyButton = screen.getByRole('button', { name: 'Party' });
    await user.click(partyButton);
    expect(partyButton).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByRole('list', { name: 'Party slots' })).toBeInTheDocument();
  });
});

describe('a companion on the character and level panels', () => {
  test('identity and attributes are plain text, not pickers or steppers', async () => {
    const user = open();
    render(<App />);

    await user.selectOptions(screen.getByLabelText('Character'), `c${ALOTH}`);

    expect(screen.getByText('Aloth', { selector: '.ro-value' })).toBeInTheDocument();
    expect(screen.getByText('Wizard', { selector: '.ro-value' })).toBeInTheDocument();
    expect(
      screen.getByText(
        'Story companion. Name, race, culture, background, class and attributes are fixed. Levels 2 to 16 are yours to plan.',
      ),
    ).toBeInTheDocument();
    expect(screen.queryByLabelText('Race')).toBeNull();
    expect(screen.queryByLabelText('Class')).toBeNull();
    expect(screen.queryByRole('button', { name: 'Increase MIG' })).toBeNull();
    expect(screen.queryByText(/Points:/)).toBeNull();
  });

  test("a companion's level 1 class lists read (0 to pick) with no Pick buttons", async () => {
    const user = open();
    render(<App />);

    const select = screen.getByLabelText('Character');
    await user.selectOptions(select, `c${ALOTH}`);

    expect(screen.getByRole('heading', { name: 'Spells (0 to pick)' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /^Pick / })).toBeNull();

    await user.selectOptions(select, `c${KANA}`);
    expect(screen.getByRole('heading', { name: 'Invocations (0 to pick)' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Phrases (0 to pick)' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /^Pick / })).toBeNull();
  });
});
