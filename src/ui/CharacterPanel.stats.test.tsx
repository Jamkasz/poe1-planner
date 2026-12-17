// @vitest-environment jsdom
import { fireEvent, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, test } from 'vitest';
import App from './App';

function setup() {
  const user = userEvent.setup();
  render(<App />);
  return user;
}

function card() {
  return screen.getByRole('region', { name: 'Stat details' });
}

describe('stat and attribute hover/focus explanations', () => {
  test('hovering a stat row shows explanation and origin, and it closes after pointer leaves', async () => {
    setup();
    const endurance = document.querySelector('[data-stat="endurance"]') as HTMLElement;
    fireEvent.mouseEnter(endurance);

    const panel = card();
    expect(within(panel).getByRole('heading', { name: 'Endurance' })).toBeInTheDocument();
    expect(within(panel).getByText('Current: 48')).toBeInTheDocument();
    expect(within(panel).getByText(/Fight stamina\. Damage lowers Endurance and Health at the same time/)).toBeInTheDocument();
    expect(within(panel).getByText('From class: 16 per level x 3 (level 1 + 2)')).toBeInTheDocument();
    expect(within(panel).getByText('From Constitution: +0% (Constitution 10)')).toBeInTheDocument();

    fireEvent.mouseLeave(endurance);
    // pointer leaves both row and card: card closes after the short delay
    await new Promise((r) => setTimeout(r, 180));
    expect(screen.queryByRole('region', { name: 'Stat details' })).toBeNull();
  });

  test('hovering another stat replaces the details', async () => {
    setup();
    const endurance = document.querySelector('[data-stat="endurance"]') as HTMLElement;
    const health = document.querySelector('[data-stat="health"]') as HTMLElement;
    fireEvent.mouseEnter(endurance);
    fireEvent.mouseEnter(health);

    const panel = card();
    expect(within(panel).getByRole('heading', { name: 'Health' })).toBeInTheDocument();
    expect(within(panel).getByText('Current: 288')).toBeInTheDocument();
    expect(within(panel).getByText('Based on Endurance x class health multiplier (6)')).toBeInTheDocument();
    expect(within(panel).getByText(/Rest restores Health, and a few abilities restore a little without resting/)).toBeInTheDocument();
    expect(within(panel).queryByText(/Only resting restores/)).toBeNull();
  });

  test('pointer movement does not chatter (aria-live off) but focus announces (polite)', async () => {
    setup();

    const endurance = document.querySelector('[data-stat="endurance"]') as HTMLElement;
    fireEvent.mouseEnter(endurance);
    const panel = card();
    expect(panel).toHaveAttribute('aria-live', 'off');
    expect(within(panel).getByRole('heading', { name: 'Endurance' })).toBeInTheDocument();
    expect(within(panel).getByText('Current: 48')).toBeInTheDocument();

    fireEvent.focus(endurance);
    expect(panel).toHaveAttribute('aria-live', 'polite');
    expect(within(panel).getByRole('heading', { name: 'Endurance' })).toBeInTheDocument();
    expect(within(panel).getByText('Current: 48')).toBeInTheDocument();
  });

  test('click/tap on stat row shows details and keeps them', async () => {
    const user = setup();
    const will = document.querySelector('[data-stat="will"]') as HTMLElement;
    await user.click(will);

    const panel = card();
    expect(within(panel).getByRole('heading', { name: 'Will' })).toBeInTheDocument();
    expect(within(panel).getByText('Current: 24')).toBeInTheDocument();
    expect(within(panel).getByText('Base: 20')).toBeInTheDocument();
    expect(within(panel).getByText('From level: +0')).toBeInTheDocument();
    expect(within(panel).getByText('From Intellect: +0 (Intellect 10)')).toBeInTheDocument();
    expect(within(panel).getByText('From Resolve: +4 (Resolve 12)')).toBeInTheDocument();

    fireEvent.blur(will);
    expect(within(panel).getByRole('heading', { name: 'Will' })).toBeInTheDocument();
    expect(within(panel).getByText('Current: 24')).toBeInTheDocument();
  });

  test('attribute row shows meaning, effect, and total on hover and on stepper focus', async () => {
    const user = setup();
    const migRow = document.querySelector('[data-attr="mig"]') as HTMLElement;
    expect(migRow).toBeTruthy();

    fireEvent.mouseEnter(migRow);
    const panel = card();
    expect(within(panel).getByRole('heading', { name: 'Might' })).toBeInTheDocument();
    expect(within(panel).getByText('Physical and spiritual strength.')).toBeInTheDocument();
    expect(within(panel).getByText('+3% Damage and Healing')).toBeInTheDocument();
    expect(within(panel).getByText('Total 11 (base 10, bonus +1)')).toBeInTheDocument();

    const inc = screen.getByRole('button', { name: 'Increase MIG' });
    await user.click(inc);
    expect(within(panel).getByRole('heading', { name: 'Might' })).toBeInTheDocument();
    expect(within(panel).getByText('Total 12 (base 11, bonus +1)')).toBeInTheDocument();
    await user.click(inc); // click again to simulate? no; check focus
    expect(card()).toHaveAttribute('aria-live', 'polite');
  });

  test('stat rows expose one tab stop and update when level changes', async () => {
    const user = setup();
    const endurance = document.querySelector('[data-stat="endurance"]') as HTMLElement;
    expect(endurance).toHaveAttribute('tabindex', '0');

    await user.click(screen.getByRole('button', { name: /Level 4/ }));
    fireEvent.focus(document.querySelector('[data-stat="endurance"]') as HTMLElement);
    const panel = card();
    expect(within(panel).getByRole('heading', { name: 'Endurance' })).toBeInTheDocument();
    expect(within(panel).getByText('Current: 96')).toBeInTheDocument();
    expect(within(panel).getByText('From class: 16 per level x 6 (level 4 + 2)')).toBeInTheDocument();
  });
});
