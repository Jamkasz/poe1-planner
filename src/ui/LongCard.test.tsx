// @vitest-environment jsdom
import { act, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import App from './App';

function mockViewport(phone: boolean, width: number) {
  Object.defineProperty(window, 'matchMedia', {
    configurable: true,
    value: (query: string) => ({ matches: phone && query === '(max-width: 720px)', media: query, onchange: null, addListener: () => {}, removeListener: () => {}, addEventListener: () => {}, removeEventListener: () => {}, dispatchEvent: () => false }),
  });
  Object.defineProperty(window, 'innerWidth', { configurable: true, value: width });
  Object.defineProperty(window, 'innerHeight', { configurable: true, value: 760 });
}
const rect = (r: { left: number; right: number; top: number; bottom: number }) => ({ ...r, x: r.left, y: r.top, width: r.right - r.left, height: r.bottom - r.top, toJSON: () => ({}) }) as DOMRect;

beforeEach(() => { localStorage.clear(); mockViewport(false, 1440); });
afterEach(() => vi.restoreAllMocks());

const card = () => document.querySelector('.info-card-long') as HTMLElement | null;
const settle = () => act(async () => { await new Promise((r) => setTimeout(r, 20)); });

describe('Slice 13 long card', () => {
  test('hovering a class option opens the long card beside the row, not the drawer', async () => {
    const user = userEvent.setup();
    render(<App />);
    await user.click(screen.getByLabelText('Class'));
    const option = within(screen.getByRole('listbox', { name: 'Class' })).getByRole('option', { name: /^Fighter/ });
    vi.spyOn(option, 'getBoundingClientRect').mockReturnValue(rect({ left: 100, right: 400, top: 200, bottom: 240 }));
    await user.hover(option);
    await settle();
    const c = card();
    expect(c).not.toBeNull();
    expect(c).toHaveAttribute('aria-label', 'Entry details');
    expect(c).toHaveAttribute('aria-live', 'off');
    expect(c!.textContent).toContain('Fighter');
    expect(c!.style.left).toBe('416px');
    expect(c!.style.width).toBe('360px');
    expect(c!.style.maxHeight).toBe('320px');
    expect(screen.getByRole('complementary', { name: 'Information' })).not.toHaveTextContent('Fighter');
  });

  test('a row near the right edge puts the card on its left, and Escape closes it', async () => {
    const user = userEvent.setup();
    render(<App />);
    await user.click(screen.getByLabelText('Race'));
    const option = within(screen.getByRole('listbox', { name: 'Race' })).getAllByRole('option')[0]!;
    vi.spyOn(option, 'getBoundingClientRect').mockReturnValue(rect({ left: 1000, right: 1400, top: 200, bottom: 240 }));
    await user.hover(option);
    await settle();
    expect(card()!.style.left).toBe('624px');
    await user.keyboard('{Escape}');
    expect(card()).toBeNull();
  });

  test('on a phone a tap on a picker option opens no floating card and hover opens nothing', async () => {
    mockViewport(true, 390);
    const user = userEvent.setup();
    render(<App />);
    await user.click(screen.getByLabelText('Class'));
    const option = within(screen.getByRole('listbox', { name: 'Class' })).getByRole('option', { name: /^Fighter/ });
    await user.hover(option);
    await user.click(option);
    await settle();
    expect(card()).toBeNull();
  });

  test('picking from a list does not pop a card by itself', async () => {
    const user = userEvent.setup();
    render(<App />);
    await user.click(screen.getByLabelText('Class'));
    await user.click(within(screen.getByRole('listbox', { name: 'Class' })).getByRole('option', { name: /^Fighter/ }));
    await settle();
    expect(card()).toBeNull();
  });
});
