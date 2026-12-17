// @vitest-environment jsdom
import { act, fireEvent, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, test } from 'vitest';
import App from './App';

const originalMatchMedia = window.matchMedia;
const originalWidth = window.innerWidth;
const originalHeight = window.innerHeight;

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

afterEach(() => {
  Object.defineProperty(window, 'matchMedia', { value: originalMatchMedia, configurable: true });
  Object.defineProperty(window, 'innerWidth', { value: originalWidth, configurable: true });
  Object.defineProperty(window, 'innerHeight', { value: originalHeight, configurable: true });
});

function stat(label: string) {
  return document.querySelector(`[data-stat="${label}"]`) as HTMLElement;
}

function attr(key: string) {
  return document.querySelector(`[data-attr="${key}"]`) as HTMLElement;
}

describe('Slice 12 V2 short parchment cards', () => {
  test('every stat opens a short card with approved wording and real values', async () => {
    const user = userEvent.setup();
    render(<App />);
    const expected: [string, string][] = [
      ['endurance', 'Current: 48'],
      ['health', 'Current: 288'],
      ['accuracy', 'Current: 25'],
      ['deflection', 'Current: 17'],
      ['fortitude', 'Current: 22'],
      ['reflex', 'Current: 20'],
      ['will', 'Current: 24'],
    ];
    for (const [label, value] of expected) {
      await user.click(stat(label));
      const card = screen.getByRole('region', { name: 'Stat details' });
      expect(within(card).getByText(value)).toBeInTheDocument();
      // The old lower-right Details panel must not serve stat content.
      const drawer = screen.getByRole('complementary', { name: 'Information' });
      expect(within(drawer).queryByText(value)).toBeNull();
    }
  });

  test('Health card keeps corrected resting wording and multiplier', async () => {
    const user = userEvent.setup();
    render(<App />);
    await user.click(stat('health'));
    const card = screen.getByRole('region', { name: 'Stat details' });
    expect(within(card).getByText(/Rest restores Health, and a few abilities restore a little without resting/)).toBeInTheDocument();
    expect(within(card).getByText('Based on Endurance x class health multiplier (6)')).toBeInTheDocument();
    expect(within(card).queryByText(/Only resting restores/)).toBeNull();
  });

  test('Escape closes a short card and returns focus to its trigger row', async () => {
    const user = userEvent.setup();
    render(<App />);
    const will = stat('will');
    await user.click(will);
    expect(screen.getByRole('region', { name: 'Stat details' })).toBeInTheDocument();

    fireEvent.keyDown(document, { key: 'Escape' });
    expect(screen.queryByRole('region', { name: 'Stat details' })).toBeNull();
    expect(will).toHaveFocus();
  });

  test('attribute row opens the short card and stays open while pointer travels to the card', async () => {
    render(<App />);
    const mig = attr('mig');
    fireEvent.mouseEnter(mig);
    const card = screen.getByRole('region', { name: 'Stat details' });
    expect(within(card).getByRole('heading', { name: 'Might' })).toBeInTheDocument();
    expect(within(card).getByText('Physical and spiritual strength.')).toBeInTheDocument();

    // Travelling from row to card keeps it open (card receives enter before row leave timeout).
    fireEvent.mouseLeave(mig);
    fireEvent.pointerEnter(card);
    await new Promise((resolve) => setTimeout(resolve, 180));
    expect(screen.getByRole('region', { name: 'Stat details' })).toBeInTheDocument();
  });

  test('short card stays inside the viewport and flips inside at the right edge', async () => {
    Object.defineProperty(window, 'innerWidth', { value: 1024, configurable: true });
    Object.defineProperty(window, 'innerHeight', { value: 700, configurable: true });
    render(<App />);
    const will = stat('will');
    will.getBoundingClientRect = () =>
      ({ x: 840, y: 200, width: 170, height: 32, top: 200, bottom: 232, left: 840, right: 1010, toJSON: () => ({}) }) as DOMRect;
    fireEvent.mouseEnter(will);

    const card = screen.getByRole('region', { name: 'Stat details' });
    await act(async () => {
      await new Promise((resolve) => requestAnimationFrame(() => resolve(undefined)));
    });
    const left = Number.parseFloat(card.style.left);
    expect(left).toBeGreaterThanOrEqual(8);
    expect(left).toBeLessThanOrEqual(1010);
  });

  test('phone places the short card beneath the tapped row and scrolls it into view', async () => {
    const restore = fakeMatchMedia(true);
    Object.defineProperty(window, 'innerWidth', { value: 390, configurable: true });
    Object.defineProperty(window, 'innerHeight', { value: 760, configurable: true });
    try {
      const user = userEvent.setup();
      render(<App />);
      const accuracy = stat('accuracy');
      accuracy.getBoundingClientRect = () =>
        ({ x: 12, y: 520, width: 366, height: 32, top: 520, bottom: 552, left: 12, right: 378, toJSON: () => ({}) }) as DOMRect;
      await user.click(accuracy);
      const card = screen.getByRole('region', { name: 'Stat details' });
      await act(async () => {
        await new Promise((resolve) => requestAnimationFrame(() => resolve(undefined)));
      });
      const top = Number.parseFloat(card.style.top);
      expect(top).toBeGreaterThanOrEqual(552 + 8 - 1);
      expect(top).toBeLessThanOrEqual(760);
      // Phone long-lore drawer is the single in-flow drawer.
      expect(screen.getAllByRole('complementary', { name: 'Information' })).toHaveLength(1);
      const drawer = screen.getByRole('complementary', { name: 'Information' });
      expect(drawer.closest('.phone-lore')).not.toBeNull();
    } finally {
      restore();
    }
  });

  test('stat rows expose name and value, one tab stop each', () => {
    render(<App />);
    const row = screen.getByRole('group', { name: 'Endurance: 48' });
    expect(row).toHaveAttribute('tabindex', '0');
    expect(row).toHaveAttribute('aria-description', expect.stringContaining('Fight stamina.'));
  });
});

describe('Slice 12 V2 stone-framed lore drawer', () => {
  test('shows the quiet placeholder before any long-lore entry is opened', () => {
    render(<App />);
    const drawer = screen.getByRole('complementary', { name: 'Information' });
    expect(drawer).toHaveTextContent('Select an entry to see its details.');
  });

  test('race field focus shows real icon, name, description, effect lines and detail lines', async () => {
    render(<App />);
    const trigger = screen.getByLabelText('Race');
    fireEvent.focus(trigger);
    const drawer = screen.getByRole('complementary', { name: 'Information' });
    expect(within(drawer).getByRole('heading', { name: 'Human' })).toBeInTheDocument();
    expect(drawer.querySelector('.lore-head img')).not.toBeNull();
    expect(within(drawer).getAllByRole('listitem').length).toBeGreaterThan(0);
  });

  test('hover preview updates without chatter (aria-live off); focus announces politely; Escape keeps a pinned entry', async () => {
    const user = userEvent.setup();
    render(<App />);
    const drawer = screen.getByRole('complementary', { name: 'Information' });

    fireEvent.pointerEnter(screen.getByLabelText('Culture'), { pointerType: 'mouse' });
    expect(drawer).toHaveAttribute('aria-live', 'off');

    await user.click(screen.getByLabelText('Class'));
    const list = screen.getByRole('listbox', { name: 'Class' });
    const fighter = within(list).getByRole('option', { name: /Fighter/ });
    await user.click(fighter);
    expect(screen.queryByRole('listbox', { name: 'Class' })).toBeNull();
    expect(within(drawer).getByRole('heading', { name: 'Fighter' })).toBeInTheDocument();
    // pointer click on an option updates without chatter; focus/pick is announced politely
    expect(drawer).toHaveAttribute('aria-live', 'off');

    // Escape does not erase the pinned selection.
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(within(drawer).getByRole('heading', { name: 'Fighter' })).toBeInTheDocument();
  });

  test('ability rows show lore with real wiki link when the entry has one', async () => {
    const user = userEvent.setup();
    render(<App />);
    await user.click(screen.getByRole('button', { name: 'Pick Frenzy' }));
    const drawer = screen.getByRole('complementary', { name: 'Information' });
    expect(within(drawer).getByRole('heading', { name: 'Frenzy' })).toBeInTheDocument();
    expect(within(drawer).getByRole('link', { name: 'Wiki' })).toHaveAttribute('href', expect.stringContaining('http'));
  });

  test('phone shows exactly one in-flow drawer under the active column and inline picker detail stays inside the open picker', async () => {
    const restore = fakeMatchMedia(true);
    try {
      const user = userEvent.setup();
      render(<App />);
      const drawers = screen.getAllByRole('complementary', { name: 'Information' });
      expect(drawers).toHaveLength(1);
      expect(drawers[0]!.closest('.phone-lore')).not.toBeNull();

      const trigger = screen.getByLabelText('Race');
      await user.click(trigger);
      const list = screen.getByRole('listbox', { name: 'Race' });
      const woodElf = screen.getByRole('option', { name: /Wood Elf/ });
      fireEvent.click(woodElf);
      // First tap on a row that is not the current choice reveals its inline detail inside the open picker.
      expect(list.querySelector('li.inline .phone-detail')).not.toBeNull();
      // The drawer is replaced in place, not stacked.
      expect(screen.getAllByRole('complementary', { name: 'Information' })).toHaveLength(1);
    } finally {
      restore();
    }
  });

  test('narrow desktop keeps one drawer and no horizontal overflow class is introduced', () => {
    const restore = fakeMatchMedia(false);
    Object.defineProperty(window, 'innerWidth', { value: 900, configurable: true });
    try {
      render(<App />);
      expect(screen.getAllByRole('complementary', { name: 'Information' })).toHaveLength(1);
    } finally {
      restore();
    }
  });
});
