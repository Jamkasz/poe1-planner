// @vitest-environment jsdom
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import App from './App';

const BODY =
  'Every choice for this character will be replaced by a random one: race, culture, background, class, attributes, all sixteen levels and skills. The name stays.';
const COMPANION_BODY =
  "Edér's race, culture, class and attributes stay as they are. Every level after the first gets random picks, and the level 1 picks stay. The name stays.";

const headerLabels = () =>
  [...document.querySelector('header .actions')!.querySelectorAll('button')].map(
    (button) => button.textContent,
  );

const klassLabel = () => screen.getByLabelText('Class').textContent;

/** "Edér, Level 1 Fighter" -> "Level 1" as the slot card shows it today. */
const ederName = () => screen.getByRole('button', { name: /^Edér, Level/ }).getAttribute('aria-label');

async function chooseClass(user: ReturnType<typeof userEvent.setup>, name: RegExp) {
  await user.click(screen.getByLabelText('Class'));
  await user.click(screen.getByRole('option', { name }));
}

beforeEach(() => {
  localStorage.clear();
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe('Randomize button', () => {
  test('sits after the toggle and before Copy link, in both modes', async () => {
    const user = userEvent.setup();
    render(<App />);

    expect(headerLabels()).toEqual(['Single', 'Party', 'Randomize', 'Copy link', 'Reset character']);
    await user.click(screen.getByRole('button', { name: 'Party' }));
    expect(headerLabels()).toEqual([
      'Single',
      'Party',
      'Randomize',
      'Copy link',
      'Reset character',
      'Reset party',
    ]);
  });

  test('an untouched character fills straight away, with no dialog and then the toast', async () => {
    const user = userEvent.setup();
    render(<App />);

    await user.click(screen.getByRole('button', { name: 'Randomize' }));

    expect(screen.queryByRole('dialog')).toBeNull();
    expect(screen.getByRole('status')).toHaveTextContent('Random build made.');
    // The fill landed: the level page now lists real picks for a real class.
    expect(klassLabel()).not.toBe('Choose');
  });

  test('a character with a choice asks first with the exact words, Cancel focused', async () => {
    const user = userEvent.setup();
    render(<App />);
    await chooseClass(user, /Wizard/);

    await user.click(screen.getByRole('button', { name: 'Randomize' }));

    const dialog = screen.getByRole('dialog');
    expect(within(dialog).getByRole('heading', { name: 'Randomize this character?' })).toBeInTheDocument();
    expect(within(dialog).getByText(BODY)).toBeInTheDocument();
    const buttons = within(dialog).getAllByRole('button');
    expect(buttons.map((button) => button.textContent)).toEqual(['Cancel', 'Randomize']);
    expect(buttons[0]).toHaveFocus();
    // The toast waits for the answer.
    expect(screen.queryByRole('status')).toBeNull();
  });

  test('Cancel changes nothing and puts focus back on Randomize', async () => {
    const user = userEvent.setup();
    render(<App />);
    await chooseClass(user, /Wizard/);

    const button = screen.getByRole('button', { name: 'Randomize' });
    await user.click(button);
    await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Cancel' }));

    expect(screen.queryByRole('dialog')).toBeNull();
    expect(klassLabel()).toBe('Wizard');
    expect(screen.queryByRole('status')).toBeNull();
    await waitFor(() => expect(button).toHaveFocus());
  });

  test('confirming fills the build and then shows the toast', async () => {
    const user = userEvent.setup();
    render(<App />);
    await chooseClass(user, /Wizard/);

    await user.click(screen.getByRole('button', { name: 'Randomize' }));
    await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Randomize' }));

    expect(screen.queryByRole('dialog')).toBeNull();
    expect(screen.getByRole('status')).toHaveTextContent('Random build made.');
    // The fill landed: levels 1 to 16 have picks, so the random class drew them on every level.
    expect(screen.getByRole('button', { name: /^Level 16, / })).toBeInTheDocument();
  });

  test('confirming puts focus on the Randomize button even when the header button is newly drawn', async () => {
    const user = userEvent.setup();
    render(<App />);
    await chooseClass(user, /Wizard/);

    const oldButton = screen.getByRole('button', { name: 'Randomize' });
    await user.click(oldButton);
    await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Randomize' }));

    // A random fill can redraw the header, so the button that was pressed is not necessarily the
    // one that has to take focus: the page's own data-focus marker finds whichever is on screen.
    await waitFor(() => {
      const current = document.querySelector('[data-focus="randomize"]');
      expect(current).not.toBeNull();
      expect(current).toHaveFocus();
    });
  });

  test('confirming puts focus back on the Randomize button', async () => {
    const user = userEvent.setup();
    render(<App />);
    await chooseClass(user, /Wizard/);

    const button = screen.getByRole('button', { name: 'Randomize' });
    await user.click(button);
    await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Randomize' }));

    // The shared dialog returns focus on its confirm path, as it already did for Cancel. jsdom has
    // no showModal, so this proves the effect and not the browser's own close behaviour.
    await waitFor(() => expect(button).toHaveFocus());
  });

  test('a typed name survives a randomize', async () => {
    const user = userEvent.setup();
    render(<App />);
    await chooseClass(user, /Wizard/);

    const name = screen.getByLabelText('Name');
    await user.clear(name);
    await user.type(name, 'Marek');
    await user.click(screen.getByRole('button', { name: 'Randomize' }));
    await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Randomize' }));

    expect((screen.getByLabelText('Name') as HTMLInputElement).value).toBe('Marek');
    expect(screen.getByRole('status')).toHaveTextContent('Random build made.');
  });

  test('a companion asks with their own name and keeps identity and level 1', async () => {
    const user = userEvent.setup();
    render(<App />);

    await user.click(screen.getByRole('button', { name: 'Party' }));
    await user.selectOptions(screen.getByLabelText('Slot 2 character'), 'c2');
    const before = ederName();
    await user.click(screen.getByRole('button', { name: /^Edér, Level/ }));
    await user.click(screen.getByRole('button', { name: 'Randomize' }));

    const dialog = screen.getByRole('dialog');
    expect(within(dialog).getByText(COMPANION_BODY)).toBeInTheDocument();
    await user.click(within(dialog).getByRole('button', { name: 'Randomize' }));

    expect(screen.getByRole('status')).toHaveTextContent('Random build made.');
    // The identity stayed: the same class and the same slot. The card now reads the furthest
    // planned level, which is the fill from level 2 up, not a change of character.
    expect(ederName()).toMatch(/^Edér, Level 16 Fighter$/);
    expect(before).toBe('Edér, Level 1 Fighter');
    expect(screen.getByLabelText('Slot 2 character')).toHaveValue('c2');
  });
});
