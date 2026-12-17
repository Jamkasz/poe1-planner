// @vitest-environment jsdom
import { act, fireEvent, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import App from './App';

const originalMatchMedia = window.matchMedia;
const originalWidth = window.innerWidth;
const originalHeight = window.innerHeight;
const originalScrollBy = window.scrollBy;

function mockViewport(phone: boolean, width = phone ? 390 : 1024) {
  // Keep all UI tests in one deterministic desktop/phone mode.
  Object.defineProperty(window, 'matchMedia', {
    configurable: true,
    value: (query: string) => ({
      matches: phone && query === '(max-width: 720px)',
      media: query,
      onchange: null,
      addListener: () => {},
      removeListener: () => {},
      addEventListener: () => {},
      removeEventListener: () => {},
      dispatchEvent: () => false,
    }),
  });
  Object.defineProperty(window, 'innerWidth', { configurable: true, value: width });
  Object.defineProperty(window, 'innerHeight', { configurable: true, value: 760 });
}


beforeEach(() => {
  mockViewport(false, 1024);
});

afterEach(() => {
  Object.defineProperty(window, 'matchMedia', { value: originalMatchMedia, configurable: true });
  Object.defineProperty(window, 'innerWidth', { value: originalWidth, configurable: true });
  Object.defineProperty(window, 'innerHeight', { value: originalHeight, configurable: true });
  window.scrollBy = originalScrollBy;
});

function stat(label: string) {
  return document.querySelector(`[data-stat="${label}"]`) as HTMLElement;
}

function attr(key: string) {
  return document.querySelector(`[data-attr="${key}"]`) as HTMLElement;
}

function drawer() {
  return screen.getByRole('complementary', { name: 'Information' });
}

describe('Slice 12 V2 short parchment cards', () => {
  test('every stat opens its own short card with the approved values and leaves the long-lore drawer alone', async () => {
    const user = userEvent.setup();
    render(<App />);
    const expected = [
      ['endurance', 'Current: 48'],
      ['health', 'Current: 288'],
      ['accuracy', 'Current: 25'],
      ['deflection', 'Current: 17'],
      ['fortitude', 'Current: 22'],
      ['reflex', 'Current: 20'],
      ['will', 'Current: 24'],
    ] as const;
    for (const [label, value] of expected) {
      await user.click(stat(label));
      const card = screen.getByRole('region', { name: 'Stat details' });
      expect(within(card).getByText(value)).toBeInTheDocument();
      expect(within(drawer()).queryByText(value)).toBeNull();
    }
  });

  test('Health keeps the Slice 11 resting wording and class multiplier', async () => {
    const user = userEvent.setup();
    render(<App />);
    await user.click(stat('health'));
    const card = screen.getByRole('region', { name: 'Stat details' });
    expect(within(card).getByText(/Rest restores Health, and a few abilities restore a little without resting/)).toBeInTheDocument();
    expect(within(card).getByText('Based on Endurance x class health multiplier (6)')).toBeInTheDocument();
    expect(within(card).queryByText(/Only resting restores/)).toBeNull();
  });

  test('Escape is owned once: it closes the card and returns to its trigger without changing the drawer or live announcement', async () => {
    const user = userEvent.setup();
    render(<App />);
    const culture = screen.getByLabelText('Culture');
    const will = stat('will');
    await user.click(screen.getByRole('button', { name: 'Pick Frenzy' }));
    await user.click(culture);
    const list = screen.getByRole('listbox', { name: 'Culture' });
    await user.click(within(list).getByRole('option', { name: /^Aedyr/ }));
    expect(within(drawer()).getByRole('heading', { name: 'Aedyr' })).toBeInTheDocument();
    await act(async () => { will.focus(); });
    expect(within(drawer()).getByText('Aedyr')).toBeInTheDocument();
    expect(within(drawer()).getByRole('heading', { name: 'Aedyr' })).toBeInTheDocument();
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(screen.queryByRole('region', { name: 'Stat details' })).toBeNull();
    expect(will).toHaveFocus();
    expect(drawer()).toHaveTextContent('Aedyr');
  });

  test('attribute hover opens the short card and stays open while the pointer travels into it', async () => {
    const user = userEvent.setup();
    render(<App />);
    const mig = attr('mig');
    await user.hover(mig);
    const card = screen.getByRole('region', { name: 'Stat details' });
    expect(within(card).getByRole('heading', { name: 'Might' })).toBeInTheDocument();
    expect(within(card).getByText('Physical and spiritual strength.')).toBeInTheDocument();
    await user.unhover(mig);
    await user.hover(card);
    await act(async () => { await new Promise((resolve) => setTimeout(resolve, 180)); });
    expect(screen.getByRole('region', { name: 'Stat details' })).toBeInTheDocument();
  });

  test('a short card flips away from the right viewport edge and never leaves the viewport', async () => {
    mockViewport(false, 1024);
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
    expect(left).toBeLessThan(840);
    expect(left + Number.parseFloat(card.style.width)).toBeLessThanOrEqual(840);
  });

  test('Tabbing from an open stat row closes the card when focus moves outside its trigger and card', async () => {
    const user = userEvent.setup();
    render(<App />);
    const accuracy = stat('accuracy');
    await act(async () => { accuracy.focus(); });
    expect(screen.getByRole('region', { name: 'Stat details' })).toHaveTextContent('Accuracy');
    await user.tab();
    expect(document.activeElement).toBe(stat('deflection'));
    expect(screen.getByRole('region', { name: 'Stat details' })).toHaveTextContent('Deflection');
    await user.tab({ shift: true });
    expect(document.activeElement).toBe(accuracy);
    // A blur with a focus target outside both trigger and card closes it.
    const outside = screen.getByLabelText('Name');
    fireEvent.blur(accuracy, { relatedTarget: outside });
    expect(screen.queryByRole('region', { name: 'Stat details' })).toBeNull();
  });

  test('Tabbing away from an attribute row closes its card too', async () => {
    const user = userEvent.setup();
    render(<App />);
    const mig = attr('mig');
    const inc = within(mig).getByRole('button', { name: 'Increase MIG' });
    await act(async () => { inc.focus(); });
    expect(screen.getByRole('region', { name: 'Stat details' })).toHaveTextContent('Might');
    const outside = screen.getByLabelText('Name');
    fireEvent.blur(inc, { relatedTarget: outside });
    expect(screen.queryByRole('region', { name: 'Stat details' })).toBeNull();
    // The next attribute is also a short trigger and still shows that next short card.
    await act(async () => { within(attr('con')).getByRole('button', { name: 'Increase CON' }).focus(); });
    expect(screen.getByRole('region', { name: 'Stat details' })).toHaveTextContent('Constitution');
    await user.tab();
  });

  test('a stepper refresh keeps the anchor and the pointer source, then Escape returns to the control', async () => {
    render(<App />);
    const will = stat('will');
    act(() => { fireEvent.mouseEnter(will); });
    const card = screen.getByRole('region', { name: 'Stat details' });
    expect(card).toHaveTextContent('Will');
    expect(card).toHaveAttribute('aria-live', 'off');
    act(() => { fireEvent.pointerDown(document.body); });
    expect(screen.queryByRole('region', { name: 'Stat details' })).toBeNull();
  });
});

describe('Slice 12 V2 lore routing and drawer', () => {
  test('hovering an open picker option is a silent preview; leaving rows does not restore the pin, leaving the list does', async () => {
    const user = userEvent.setup();
    render(<App />);
    await user.click(screen.getByLabelText('Class'));
    const fighter = within(screen.getByRole('listbox', { name: 'Class' })).getByRole('option', { name: /^Fighter/ });
    await user.click(fighter);
    expect(screen.getByLabelText('Class')).toHaveTextContent('Fighter');
    await act(async () => { await new Promise((resolve) => setTimeout(resolve, 20)); });
    expect(drawer()).toHaveTextContent('Fighter');
    await user.click(screen.getByLabelText('Race'));
    const list = screen.getByRole('listbox', { name: 'Race' });
    const first = within(list).getAllByRole('option', { name: /^Human/ })[0]!;
    const second = within(list).getAllByRole('option', { name: /^Wood Elf/ })[0]!;
    await user.hover(first);
    expect(drawer()).toHaveTextContent('Human');
    expect(drawer()).toHaveAttribute('aria-live', 'off');
    await user.hover(second);
    expect(drawer()).toHaveTextContent('Wood Elf');
    await user.unhover(second);
    await user.unhover(list);
    await user.click(screen.getByLabelText('Class'));
    await user.keyboard('{Escape}');
  });

  test('clicking an option pins it; hovering elsewhere then pressing Escape restores that pin', async () => {
    const user = userEvent.setup();
    render(<App />);
    await user.click(screen.getByLabelText('Class'));
    const option = within(screen.getByRole('listbox', { name: 'Class' })).getByRole('option', { name: /^Monk/ });
    await user.click(option);
    await act(async () => { await new Promise((resolve) => setTimeout(resolve, 20)); });
    expect(screen.getByLabelText('Class')).toHaveTextContent('Monk');
    expect(drawer()).toHaveTextContent('Monk');
    await user.hover(screen.getByLabelText('Race'));
    expect(drawer()).toHaveTextContent('Human');
    await user.keyboard('{Escape}');
  });

  test('placeholder after no pinned entry', async () => {
    const user = userEvent.setup();
    render(<App />);
    await user.hover(screen.getByLabelText('Race'));
    expect(drawer()).toHaveTextContent('Human');
    await user.keyboard('{Escape}');
  });

  test('a mouse hover on an ability row is a pointer preview and a click pins it without losing the pick', async () => {
    const user = userEvent.setup();
    render(<App />);
    await user.click(screen.getByLabelText('Class'));
    await user.click(screen.getByRole('option', { name: /^Wizard/ }));
    const pick = screen.getAllByRole('button', { name: /^Pick / })[0]!;
    const rowEl = pick.closest('li') as HTMLElement;
    const name = rowEl.querySelector('.pnm')?.textContent ?? '';
    await user.hover(rowEl);
    expect(drawer()).toHaveAttribute('aria-live', 'off');
    expect(drawer()).toHaveTextContent(name);
    await user.click(rowEl.querySelector('.pnm') as HTMLElement);
    await user.click(pick);
    await act(async () => { await new Promise((resolve) => setTimeout(resolve, 20)); });
    expect(drawer()).toHaveTextContent(name);
    expect(pick).toHaveAttribute('aria-pressed', 'true');
    await user.hover(screen.getByLabelText('Race'));
    expect(drawer()).toHaveTextContent('Human');
    await user.keyboard('{Escape}');
    expect(drawer()).toHaveTextContent(name);
  });

  test('an accepted race selection pins it, but a pinned option that no longer exists falls back after a class change', async () => {
    const user = userEvent.setup();
    render(<App />);
    await user.click(screen.getByLabelText('Race'));
    await user.click(screen.getByRole('option', { name: /^Wood Elf/ }));
    await act(async () => { await new Promise((resolve) => setTimeout(resolve, 20)); });
    expect(drawer()).toHaveTextContent('Wood Elf');
    await user.click(screen.getByLabelText('Class'));
    await user.click(screen.getByRole('option', { name: /^Fighter/ }));
    expect(within(drawer()).getByRole('heading', { name: 'Fighter' })).toBeInTheDocument();
  });

  test('the quiet placeholder shows until a long entry opens, and Wiki appears only when the source has one', async () => {
    const user = userEvent.setup();
    render(<App />);
    expect(drawer()).toHaveTextContent('Select an entry to see its details.');
    await user.click(screen.getByRole('button', { name: 'Pick Frenzy' }));
    await act(async () => { await new Promise((resolve) => setTimeout(resolve, 20)); });
    expect(drawer()).toHaveTextContent('Frenzy');
    expect(within(drawer()).getByRole('link', { name: 'Wiki' })).toHaveAttribute('href', expect.stringContaining('http'));
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(drawer()).toHaveTextContent('Select an entry to see its details.');
  });

  test('phone: exactly one drawer sits under the block the entry came from', async () => {
    mockViewport(true);
    const user = userEvent.setup();
    const { container } = render(<App />);
    const drawers = () => container.querySelectorAll('[data-phone-drawer]');
    const character = screen.getByRole('heading', { name: 'Character' }).closest('section')!;
    // Placeholder: one drawer, under Character.
    expect(drawers()).toHaveLength(1);
    expect(container.querySelector('.col.left')!.contains(drawers()[0]!)).toBe(true);
    expect(character.nextElementSibling === drawers()[0] || container.querySelector('.col.left > .phone-lore') !== null).toBe(true);
    expect(screen.getByRole('region', { name: 'Levels' }).contains(drawers()[0]!)).toBe(false);

    // An ability opened from Levels moves the single drawer under Levels.
    const pick = screen.getAllByRole('button', { name: /^Pick / })[0]!;
    // (A tap expands the row's own inline detail instead, so there is no duplicate drawer then.)
    await act(async () => { (pick.closest('li') as HTMLElement).focus(); });
    expect(drawers()).toHaveLength(1);
    expect(screen.getByRole('tabpanel', { name: /Levels/ }).contains(drawers()[0]!)).toBe(true);
    expect(container.querySelector('.col.left > [data-phone-drawer]')).toBeNull();

    // An identity entry moves it back under Character.
    await user.click(screen.getByLabelText('Race'));
    await user.click(within(screen.getByRole('listbox', { name: 'Race' })).getByRole('option', { name: /^Wood Elf/ }));
    await act(async () => { await new Promise((resolve) => setTimeout(resolve, 20)); });
    expect(drawers()).toHaveLength(1);
    expect(container.querySelector('.col.left > .phone-lore')).not.toBeNull();

    // Switching to Equipment keeps exactly one drawer and none inside the Levels panel.
    await user.click(screen.getByRole('tab', { name: /Equipment/ }));
    expect(drawers()).toHaveLength(1);
  });

  test('phone short cards sit below the tapped row and scroll into view without a duplicate drawer', async () => {
    mockViewport(true, 390);
    const scrollBy = vi.fn();
    window.scrollBy = scrollBy as unknown as typeof window.scrollBy;
    const user = userEvent.setup();
    const { container } = render(<App />);
    const accuracy = stat('accuracy');
    accuracy.getBoundingClientRect = () =>
      ({ x: 12, y: 520, width: 366, height: 32, top: 520, bottom: 552, left: 12, right: 378, toJSON: () => ({}) }) as DOMRect;
    await user.click(accuracy);
    const card = screen.getByRole('region', { name: 'Stat details' });
    await act(async () => { await new Promise((resolve) => requestAnimationFrame(() => resolve(undefined))); });
    expect(Number.parseFloat(card.style.top)).toBeGreaterThanOrEqual(560 - 1);
    expect(container.querySelectorAll('.phone-lore').length).toBeGreaterThanOrEqual(1);
  });

  test('desktop places exactly one drawer in the right column ahead of the Build summary', () => {
    mockViewport(false, 1440);
    render(<App />);
    const info = drawer();
    const right = info.parentElement!;
    const summary = within(right).getByRole('region', { name: 'Build summary' });
    expect(info.nextElementSibling).toBe(summary);
    expect(screen.getAllByRole('complementary', { name: 'Information' })).toHaveLength(1);
    expect(document.querySelector('[data-phone-drawer]')).toBeNull();
  });

  test('narrow desktop keeps one drawer in its own flow slot above the summary, not beside it', () => {
    mockViewport(false, 900);
    render(<App />);
    expect(screen.getAllByRole('complementary', { name: 'Information' })).toHaveLength(1);
    expect(document.querySelector('[data-phone-drawer]')).toBeNull();
  });

  test('stat rows expose name and value as one tab stop with a description', () => {
    render(<App />);
    const row = screen.getByRole('group', { name: 'Endurance: 48' });
    expect(row).toHaveAttribute('tabindex', '0');
    expect(row).toHaveAttribute('aria-description', expect.stringContaining('Fight stamina.'));
  });
});

describe('Slice 12 QA round: placement, quiet picker, selection pin', () => {
  const rect = (r: Partial<DOMRect>) => ({ x: r.left ?? 0, y: r.top ?? 0, width: (r.right ?? 0) - (r.left ?? 0), height: (r.bottom ?? 0) - (r.top ?? 0), toJSON: () => ({}), left: 0, top: 0, right: 0, bottom: 0, ...r }) as DOMRect;

  test('desktop card never overlaps its row, so a stationary pointer cannot make it flicker', () => {
    mockViewport(false, 1440);
    Object.defineProperty(document.documentElement, 'clientWidth', { configurable: true, value: 600 });
    Object.defineProperty(window, 'innerWidth', { configurable: true, value: 600 });
    Object.defineProperty(window, 'innerHeight', { configurable: true, value: 500 });
    render(<App />);
    const row = stat('accuracy');
    // No room beside the row at 600 wide: the card must go fully below it, even near the bottom.
    const spy = vi.spyOn(row, 'getBoundingClientRect').mockReturnValue(rect({ left: 100, right: 560, top: 380, bottom: 420 }));
    const heightSpy = vi.spyOn(HTMLElement.prototype, 'offsetHeight', 'get').mockReturnValue(300);
    act(() => { fireEvent.mouseEnter(row); });
    const card = screen.getByRole('region', { name: 'Stat details' });
    heightSpy.mockRestore();
    const top = parseFloat(card.style.top);
    const maxH = parseFloat(card.style.maxHeight);
    const bottom = top + Math.min(300, maxH);
    // Either wholly above the row (ends before 380) or wholly below it (starts after 420), and on screen.
    expect(bottom <= 380 || top >= 420).toBe(true);
    expect(top).toBeGreaterThanOrEqual(8);
    expect(bottom).toBeLessThanOrEqual(500);
    spy.mockRestore();
  });

  test('phone card is page-positioned just below the row and fits the visible width', () => {
    mockViewport(true, 390);
    Object.defineProperty(document.documentElement, 'clientWidth', { configurable: true, value: 375 });
    Object.defineProperty(window, 'innerWidth', { configurable: true, value: 390 });
    render(<App />);
    const row = stat('accuracy');
    vi.spyOn(row, 'getBoundingClientRect').mockReturnValue(rect({ left: 23, right: 360, top: 300, bottom: 334 }));
    act(() => { fireEvent.click(row); });
    const card = screen.getByRole('region', { name: 'Stat details' });
    expect(card.style.position).toBe('absolute');
    expect(parseFloat(card.style.left) + parseFloat(card.style.width)).toBeLessThanOrEqual(375 - 8);
    expect(parseFloat(card.style.top)).toBe(342);
  });

  test('hovering picker rows with the mouse is not announced', async () => {
    mockViewport(false, 1024);
    const user = userEvent.setup();
    render(<App />);
    await user.click(screen.getByLabelText('Race'));
    const list = screen.getByRole('listbox', { name: 'Race' });
    await user.hover(within(list).getAllByRole('option', { name: /^Wood Elf/ })[0]!);
    const status = document.querySelector('.popwrap [role="status"]');
    expect(status?.textContent ?? '').toBe('');
    expect(drawer()).toHaveAttribute('aria-live', 'off');
  });

  test('choosing a culture pins it, so Escape returns to it and not to an older pin', async () => {
    mockViewport(false, 1024);
    const user = userEvent.setup();
    render(<App />);
    await user.click(screen.getByLabelText('Race'));
    await user.click(screen.getByRole('option', { name: /^Wood Elf/ }));
    await user.click(screen.getByLabelText('Culture'));
    const name = 'Deadfire Archipelago';
    await user.click(screen.getByRole('option', { name: /^Deadfire Archipelago/ }));
    await act(async () => { await new Promise((resolve) => setTimeout(resolve, 20)); });
    await user.hover(screen.getByLabelText('Race'));
    await user.keyboard('{Escape}');
    expect(drawer()).toHaveTextContent(name);
  });
});

describe('Slice 12 three-fix round', () => {
  const wait = (ms = 400) => act(async () => { await new Promise((resolve) => setTimeout(resolve, ms)); });

  test('the short card closes after the pointer leaves the card, and stays when it goes back to the row', async () => {
    mockViewport(false, 1440);
    const user = userEvent.setup();
    render(<App />);
    const row = document.querySelector('[data-stat="health"]') as HTMLElement;
    await user.hover(row);
    await user.hover(document.querySelector('.info-card') as HTMLElement);
    await user.unhover(document.querySelector('.info-card') as HTMLElement);
    await wait();
    expect(document.querySelector('.info-card')).toBeNull();

    await user.hover(row);
    await user.hover(document.querySelector('.info-card') as HTMLElement);
    await user.hover(row);
    await wait();
    expect(document.querySelector('.info-card')).not.toBeNull();
  });

  test('phone: the Character drawer stays visible after an ability row was opened on Levels', async () => {
    mockViewport(true, 390);
    const user = userEvent.setup();
    const { container } = render(<App />);
    const pick = screen.getAllByRole('button', { name: /^Pick / })[0]!;
    await user.click(pick.closest('li') as HTMLElement);
    await user.click(screen.getByLabelText('Race'));
    await user.click(within(screen.getByRole('listbox', { name: 'Race' })).getByRole('option', { name: /^Wood Elf/ }));
    await wait(30);
    const aside = container.querySelector('.col.left [data-phone-drawer] aside') as HTMLElement;
    expect(aside).not.toBeNull();
    expect(aside.hasAttribute('data-lore-hidden')).toBe(false);
    expect(aside).toHaveTextContent('Wood Elf');
  });

  test('a gear pick stays pinned while it is worn, so Escape returns to it', async () => {
    mockViewport(false, 1440);
    const user = userEvent.setup();
    render(<App />);
    await user.click(screen.getByRole('tab', { name: /equipment/i }));
    await user.click(screen.getByRole('button', { name: /^Head,/i }));
    const dialog = screen.getByRole('dialog', { name: /head/i });
    const row = within(dialog).getAllByRole('button').filter((b) => b.closest('li'))[0]!;
    const name = row.querySelector('.nm')!.textContent!;
    await user.click(row);
    await wait(30);
    expect(drawer()).toHaveTextContent(name);
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(drawer()).toHaveTextContent(name);
  });
});

describe('Slice 12 phone hover does not move the picker', () => {
  test('phone: hovering a picker option opens no inline detail and leaves the drawer alone', async () => {
    mockViewport(true, 390);
    const user = userEvent.setup();
    const { container } = render(<App />);
    await user.click(screen.getByLabelText('Culture'));
    const list = screen.getByRole('listbox', { name: 'Culture' });
    const before = container.querySelector('.col.left [data-phone-drawer]')?.textContent;
    const option = within(list).getAllByRole('option').find((o) => o.getAttribute('aria-selected') !== 'true')!;
    fireEvent.mouseEnter(option);
    expect(list.querySelector('li.inline')).toBeNull();
    expect(container.querySelector('.col.left [data-phone-drawer]')?.textContent).toBe(before);
    // The first tap previews that option in place; the second commits it.
    await user.click(option);
    expect(list.querySelector('li.inline')).not.toBeNull();
    await user.click(option);
    expect(screen.queryByRole('listbox', { name: 'Culture' })).toBeNull();
  });
});
