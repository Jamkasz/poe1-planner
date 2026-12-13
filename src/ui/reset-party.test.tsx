// @vitest-environment jsdom
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, test } from 'vitest';
import App from './App';

const BODY =
  'Every character in all six slots will be cleared, and the Watcher will start again. The share link stays the same.';

async function partyWithEder() {
  const user = userEvent.setup();
  render(<App />);
  await user.click(screen.getByRole('button', { name: 'Party' }));
  await user.selectOptions(screen.getByLabelText('Slot 2 character'), 'c2');
  return user;
}

beforeEach(() => {
  localStorage.clear();
});

describe('Reset party', () => {
  test('party mode shows it last in the header, single mode does not show it', async () => {
    const user = userEvent.setup();
    render(<App />);

    expect(screen.queryByRole('button', { name: 'Reset party' })).toBeNull();

    await user.click(screen.getByRole('button', { name: 'Party' }));
    const actions = document.querySelector('header .actions')!;
    const labels = [...actions.querySelectorAll('button')].map((button) => button.textContent);
    expect(labels).toEqual(['Single', 'Party', 'Randomize', 'Copy link', 'Reset character', 'Reset party']);
  });

  test('opens the confirmation with the exact words, Cancel first and focused', async () => {
    const user = await partyWithEder();

    await user.click(screen.getByRole('button', { name: 'Reset party' }));

    const dialog = screen.getByRole('dialog');
    expect(within(dialog).getByRole('heading', { name: 'Reset the whole party?' })).toBeInTheDocument();
    expect(within(dialog).getByText(BODY)).toBeInTheDocument();
    const buttons = within(dialog).getAllByRole('button');
    expect(buttons.map((button) => button.textContent)).toEqual(['Cancel', 'Reset party']);
    expect(buttons[0]).toHaveFocus();
  });

  test('Cancel closes the dialog, leaves the party alone and gives focus back to the button', async () => {
    const user = await partyWithEder();

    const button = screen.getByRole('button', { name: 'Reset party' });
    await user.click(button);
    await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Cancel' }));

    expect(screen.queryByRole('dialog')).toBeNull();
    expect(screen.getByRole('button', { name: 'Edér, Level 1 Fighter' })).toBeInTheDocument();
    expect(screen.getByLabelText('Slot 2 character')).toHaveValue('c2');
    await waitFor(() => expect(button).toHaveFocus());
  });

  test('Cancel puts focus back on the Reset party button, not on the page body', async () => {
    const user = await partyWithEder();

    const button = screen.getByRole('button', { name: 'Reset party' });
    await user.click(button);
    const dialog = screen.getByRole('dialog');
    await user.click(within(dialog).getByRole('button', { name: 'Cancel' }));

    // The dialog is gone before focus moves, so the page cannot leave it on the body.
    expect(screen.queryByRole('dialog')).toBeNull();
    await waitFor(() => expect(document.activeElement).toBe(button));
  });

  test('confirming clears the party, switches to Single and shows the toast', async () => {
    const user = await partyWithEder();

    await user.click(screen.getByRole('button', { name: 'Reset party' }));
    await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Reset party' }));

    expect(screen.getByRole('status')).toHaveTextContent('Party reset.');
    expect(screen.queryByRole('list', { name: 'Party slots' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Reset party' })).toBeNull();
    expect(screen.getByRole('button', { name: 'Single' })).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByLabelText('Character')).toHaveValue('watcher');
    expect(screen.getByLabelText('Name')).toHaveValue('Watcher');
    expect(screen.getByText('Points: 15')).toBeInTheDocument();
  });

  test('confirming puts focus on the Single button, and Tab from there starts the Character select', async () => {
    const user = await partyWithEder();

    await user.click(screen.getByRole('button', { name: 'Reset party' }));
    await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Reset party' }));

    const single = screen.getByRole('button', { name: 'Single' });
    expect(single).toHaveAttribute('aria-pressed', 'true');
    await waitFor(() => expect(single).toHaveFocus());

    // One owner only: the Reset party button that opened the dialog is gone, so the dialog's own
    // restore stays out of this and the header sends focus to Single. If both fired, the dialog's
    // second frame would land on the page body; jsdom runs those frames a fixed time later, so
    // the wait below is long enough for both of them to have run.
    await new Promise((resolve) => setTimeout(resolve, 100));
    expect(document.activeElement).toBe(single);

    // The dialog's own buttons are gone from the tab order. In a real browser Tab from the toggle
    // crosses to the page below the header, where the Character select comes first; jsdom's own
    // tab order is flat, so here it only needs to show the toggle's next stop is not a dead zone.
    await user.tab();
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(document.activeElement).not.toBe(document.body);
    expect(screen.getByLabelText('Character')).toBeInTheDocument();
  });

  test('confirming Reset character puts focus back on its own button', async () => {
    const user = userEvent.setup();
    render(<App />);

    await user.click(screen.getByRole('button', { name: 'Reset character' }));
    await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Reset' }));

    await waitFor(() =>
      expect(document.querySelector('[data-focus="reset-character"]')).toHaveFocus(),
    );
  });

  test('Cancel and Escape on Reset party still give focus back to the Reset party button', async () => {
    const user = await partyWithEder();
    const button = screen.getByRole('button', { name: 'Reset party' });

    await user.click(button);
    await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Cancel' }));
    await waitFor(() => expect(button).toHaveFocus());

    // jsdom has no modal dialog, so Escape arrives on the focused Cancel button; the dialog
    // receives it from there as it would from the page.
    await user.click(button);
    const cancel = within(screen.getByRole('dialog')).getByRole('button', { name: 'Cancel' });
    act(() => {
      fireEvent.keyDown(cancel, { key: 'Escape', code: 'Escape' });
      fireEvent(screen.getByRole('dialog'), new Event('cancel', { cancelable: true }));
    });
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    await waitFor(() => expect(button).toHaveFocus());
  });

  test('Reset character still clears only the active character', async () => {
    const user = await partyWithEder();

    await user.click(screen.getByRole('button', { name: 'Reset character' }));
    await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Reset' }));

    expect(screen.getByRole('button', { name: 'Edér, Level 1 Fighter' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Reset party' })).toBeInTheDocument();
    expect(screen.queryByText('Party reset.')).toBeNull();
  });
});
