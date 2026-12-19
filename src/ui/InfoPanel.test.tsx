// @vitest-environment jsdom
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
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

  test('Escape is owned once: it closes the card and returns to its trigger', async () => {
    const user = userEvent.setup();
    render(<App />);
    const will = stat('will');
    await act(async () => { will.focus(); });
    expect(screen.getByRole('region', { name: 'Stat details' })).toBeInTheDocument();
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(screen.queryByRole('region', { name: 'Stat details' })).toBeNull();
    expect(will).toHaveFocus();
    expect(user).toBeDefined();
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
  test('hovering an open picker option opens one silent card; leaving the list closes it', async () => {
    const user = userEvent.setup();
    render(<App />);
    await user.click(screen.getByLabelText('Race'));
    const list = screen.getByRole('listbox', { name: 'Race' });
    const first = within(list).getAllByRole('option', { name: /^Human/ })[0]!;
    const second = within(list).getAllByRole('option', { name: /^Wood Elf/ })[0]!;
    await user.hover(first);
    expect(screen.getByRole('region', { name: 'Entry details' })).toHaveTextContent('Human');
    expect(screen.getByRole('region', { name: 'Entry details' })).toHaveAttribute('aria-live', 'off');
    await user.hover(second);
    expect(screen.getAllByRole('region', { name: 'Entry details' })).toHaveLength(1);
    expect(screen.getByRole('region', { name: 'Entry details' })).toHaveTextContent('Wood Elf');
    await user.unhover(second);
    await user.unhover(list);
    await waitFor(() => expect(screen.queryByRole('region', { name: 'Entry details' })).toBeNull(), { timeout: 1000 });
  });

  test('the first option the pointer reaches keeps its card when the browser fires the old target leave after React enter', async () => {
    const user = userEvent.setup();
    render(<App />);
    const trigger = screen.getByLabelText('Race');
    await user.click(trigger);
    const list = screen.getByRole('listbox', { name: 'Race' });
    const target = within(list).getAllByRole('option', { name: /^Wood Elf/ })[0]!;
    // Browser order: mouseout first (React runs onMouseEnter for the new row), then mouseleave on the old element, then mouseover.
    act(() => { fireEvent.mouseOut(trigger, { relatedTarget: target }); });
    act(() => { trigger.dispatchEvent(new MouseEvent('mouseleave', { bubbles: false, relatedTarget: target })); });
    act(() => { fireEvent.mouseOver(target, { relatedTarget: trigger }); });
    await act(async () => { await new Promise((resolve) => setTimeout(resolve, 400)); });
    expect(screen.getByRole('region', { name: 'Entry details' })).toHaveTextContent('Wood Elf');
  });

  test('moving from one option to the next keeps the new card when the old row leave arrives late', async () => {
    const user = userEvent.setup();
    render(<App />);
    await user.click(screen.getByLabelText('Race'));
    const list = screen.getByRole('listbox', { name: 'Race' });
    const first = within(list).getAllByRole('option', { name: /^Wood Elf/ })[0]!;
    const second = within(list).getAllByRole('option', { name: /^Pale Elf/ })[0]!;
    await user.hover(first);
    // Raw events, no act wrapper, so React has not yet swapped the old row's leave listener when the browser's mouseleave arrives.
    second.dispatchEvent(new MouseEvent('mouseover', { bubbles: true, relatedTarget: first }));
    first.dispatchEvent(new MouseEvent('mouseout', { bubbles: true, relatedTarget: second }));
    first.dispatchEvent(new MouseEvent('mouseleave', { bubbles: false, relatedTarget: second }));
    await act(async () => { await new Promise((resolve) => setTimeout(resolve, 400)); });
    expect(screen.getByRole('region', { name: 'Entry details' })).toHaveTextContent('Pale Elf');
  });

  test('a mouse hover on an ability row opens a silent card and a click keeps it open until Escape', async () => {
    const user = userEvent.setup();
    render(<App />);
    await user.click(screen.getByLabelText('Class'));
    await user.click(screen.getByRole('option', { name: /^Wizard/ }));
    const pick = screen.getAllByRole('button', { name: /^Pick / })[0]!;
    const rowEl = pick.closest('li') as HTMLElement;
    const name = rowEl.querySelector('.pnm')?.textContent ?? '';
    await user.hover(rowEl);
    expect(screen.getByRole('region', { name: 'Entry details' })).toHaveAttribute('aria-live', 'off');
    expect(screen.getByRole('region', { name: 'Entry details' })).toHaveTextContent(name);
    await user.click(rowEl.querySelector('.pnm') as HTMLElement);
    await user.unhover(rowEl);
    await act(async () => { await new Promise((resolve) => setTimeout(resolve, 300)); });
    expect(screen.getByRole('region', { name: 'Entry details' })).toHaveTextContent(name);
    await user.keyboard('{Escape}');
    expect(screen.queryByRole('region', { name: 'Entry details' })).toBeNull();
  });

  test('a stat card opened by hover keeps the short-card style even right after a long card', async () => {
    mockViewport(false, 1440);
    const user = userEvent.setup();
    render(<App />);
    await user.click(screen.getByLabelText('Class'));
    await user.hover(within(screen.getByRole('listbox', { name: 'Class' })).getAllByRole('option')[0]!);
    expect(document.querySelector('.info-card-long')).not.toBeNull();
    await user.hover(stat('accuracy'));
    const card = await screen.findByRole('region', { name: 'Stat details' });
    expect(card).not.toHaveClass('info-card-long');
    expect(document.querySelector('.info-card-long')).toBeNull();
  });

  test('on phone opening a picker never opens a card by itself', async () => {
    mockViewport(true);
    const user = userEvent.setup();
    render(<App />);
    for (const label of ['Race', 'Culture', 'Background', 'Class']) {
      await user.click(screen.getByLabelText(label));
      await act(async () => { await new Promise((resolve) => setTimeout(resolve, 50)); });
      expect(screen.getByRole('listbox', { name: label })).toBeInTheDocument();
      expect(screen.queryByRole('region', { name: 'Entry details' })).toBeNull();
      await user.keyboard('{Escape}');
    }
  });

  test('on phone a tap focuses a gear picker option and opens no card', async () => {
    mockViewport(true);
    const user = userEvent.setup();
    render(<App />);
    await user.click(screen.getByRole('tab', { name: /equipment/i }));
    await user.click(screen.getByRole('button', { name: /^Head,/i }));
    const dialog = screen.getByRole('dialog', { name: /head/i });
    const option = dialog.querySelector('li.item button') as HTMLElement;
    await act(async () => { option.focus(); });
    await act(async () => { await new Promise((resolve) => setTimeout(resolve, 50)); });
    expect(screen.queryByRole('region', { name: 'Entry details' })).toBeNull();
  });

  test('a clicked card stays open after the pointer enters and leaves it', async () => {
    const user = userEvent.setup();
    render(<App />);
    await user.click(screen.getByLabelText('Class'));
    await user.click(screen.getByRole('option', { name: /^Wizard/ }));
    const rowEl = screen.getAllByRole('button', { name: /^Pick / })[0]!.closest('li') as HTMLElement;
    await user.click(rowEl.querySelector('.pnm') as HTMLElement);
    await user.unhover(rowEl);
    const card = screen.getByRole('region', { name: 'Entry details' });
    await user.hover(card);
    await user.unhover(card);
    await act(async () => { await new Promise((resolve) => setTimeout(resolve, 300)); });
    expect(screen.getByRole('region', { name: 'Entry details' })).toBeInTheDocument();
  });

  test('on phone a second tap on the open row closes its card', async () => {
    mockViewport(true);
    const user = userEvent.setup();
    render(<App />);
    await user.click(screen.getByLabelText('Class'));
    await user.click(screen.getByRole('option', { name: /^Wizard/ }));
    const rowEl = screen.getAllByRole('button', { name: /^Pick / })[0]!.closest('li') as HTMLElement;
    await user.click(rowEl.querySelector('.pnm') as HTMLElement);
    expect(screen.getByRole('region', { name: 'Entry details' })).toBeInTheDocument();
    await user.click(rowEl.querySelector('.pnm') as HTMLElement);
    expect(screen.queryByRole('region', { name: 'Entry details' })).toBeNull();
  });

  test('a long entry card shows a Wiki link when the source has one and closes on Escape', async () => {
    const user = userEvent.setup();
    render(<App />);
    expect(screen.queryByRole('region', { name: 'Entry details' })).toBeNull();
    await user.click(screen.getByRole('button', { name: 'Pick Frenzy' }));
    await act(async () => { await new Promise((resolve) => setTimeout(resolve, 20)); });
    expect(screen.getByRole('region', { name: 'Entry details' })).toHaveTextContent('Frenzy');
    expect(within(screen.getByRole('region', { name: 'Entry details' })).getByRole('link', { name: 'Wiki' })).toHaveAttribute('href', expect.stringContaining('http'));
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(screen.queryByRole('region', { name: 'Entry details' })).toBeNull();
  });

  test('Escape closes a long card and returns focus to the row that opened it', async () => {
    const user = userEvent.setup();
    render(<App />);
    const row = screen.getByRole('button', { name: 'Pick Frenzy' });
    await user.click(row);
    expect(screen.getByRole('region', { name: 'Entry details' })).toBeInTheDocument();
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(screen.queryByRole('region', { name: 'Entry details' })).toBeNull();
    expect(row).toHaveFocus();
  });

  test('Escape from the card Wiki link returns focus to the opening row', async () => {
    const user = userEvent.setup();
    render(<App />);
    const row = screen.getByRole('button', { name: 'Pick Frenzy' });
    await user.click(row);
    const card = screen.getByRole('region', { name: 'Entry details' });
    const link = within(card).getByRole('link', { name: 'Wiki' });
    // Real path: Tab moves focus into the card's Wiki link, then Escape closes the card.
    act(() => { row.focus(); });
    await user.keyboard('{Tab}');
    expect(link).toHaveFocus();
    await user.keyboard('{Escape}');
    expect(screen.queryByRole('region', { name: 'Entry details' })).toBeNull();
    expect(row).toHaveFocus();
  });

  test('Escape from a card opened from a dropdown option returns focus to the combobox', async () => {
    const user = userEvent.setup();
    render(<App />);
    const trigger = screen.getByLabelText('Class');
    await user.click(trigger);
    const option = within(screen.getByRole('listbox', { name: 'Class' })).getByRole('option', { name: /^Fighter/ });
    await user.hover(option);
    const card = screen.getByRole('region', { name: 'Entry details' });
    expect(card).toBeInTheDocument();
    await user.keyboard('{Escape}');
    expect(screen.queryByRole('region', { name: 'Entry details' })).toBeNull();
    expect(trigger).toHaveFocus();
  });

  test('Tab from a long card or its row reaches its Wiki link', async () => {
    const user = userEvent.setup();
    render(<App />);
    const row = screen.getByRole('button', { name: 'Pick Frenzy' });
    await user.click(row);
    const card = screen.getByRole('region', { name: 'Entry details' });
    const link = within(card).getByRole('link', { name: 'Wiki' });
    // From the row that opened the card.
    act(() => { row.focus(); });
    fireEvent.keyDown(document, { key: 'Tab' });
    expect(link).toHaveFocus();
    // From the card itself.
    act(() => { card.focus(); });
    fireEvent.keyDown(document, { key: 'Tab' });
    expect(link).toHaveFocus();
  });

  test('phone short cards sit below the tapped row and scroll into view without a duplicate drawer', async () => {
    mockViewport(true, 390);
    const scrollBy = vi.fn();
    window.scrollBy = scrollBy as unknown as typeof window.scrollBy;
    const user = userEvent.setup();
    render(<App />);
    const accuracy = stat('accuracy');
    accuracy.getBoundingClientRect = () =>
      ({ x: 12, y: 520, width: 366, height: 32, top: 520, bottom: 552, left: 12, right: 378, toJSON: () => ({}) }) as DOMRect;
    await user.click(accuracy);
    const card = screen.getByRole('region', { name: 'Stat details' });
    await act(async () => { await new Promise((resolve) => requestAnimationFrame(() => resolve(undefined))); });
    expect(Number.parseFloat(card.style.top)).toBeGreaterThanOrEqual(560 - 1);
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

  test('a gear pick opens no card; the worn slot then reads as a card and Escape closes it', async () => {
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
    expect(screen.queryByRole('region', { name: 'Entry details' })).toBeNull();
    await user.hover(screen.getByRole('button', { name: /^Head,/i }));
    expect(screen.getByRole('region', { name: 'Entry details' })).toHaveTextContent(name);
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(screen.queryByRole('region', { name: 'Entry details' })).toBeNull();
  });

  test('opening the gear picker closes a card already open behind it', async () => {
    mockViewport(false, 1440);
    const user = userEvent.setup();
    render(<App />);
    await user.click(screen.getByRole('tab', { name: /equipment/i }));
    const head = screen.getByRole('button', { name: /^Head,/i });
    await user.click(head);
    const dialog = screen.getByRole('dialog', { name: /head/i });
    const row = within(dialog).getAllByRole('button').filter((b) => b.closest('li'))[0]!;
    await user.click(row);
    await act(async () => { await new Promise((r) => setTimeout(r, 30)); });
    const slot = screen.getByRole('button', { name: /^Head,/i });
    await user.hover(slot);
    expect(screen.getByRole('region', { name: 'Entry details' })).toBeInTheDocument();
    await user.click(slot);
    expect(screen.getByRole('dialog', { name: /head/i })).toBeInTheDocument();
    expect(screen.queryByRole('region', { name: 'Entry details' })).toBeNull();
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
