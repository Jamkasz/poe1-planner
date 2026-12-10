// @vitest-environment jsdom
import { fireEvent, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, test } from 'vitest';
import App from './App';
import { DATA } from '../data';

function setup() {
  const user = userEvent.setup();
  render(<App />);
  return user;
}

describe('CharacterPanel', () => {
  test("shows 'Points: 15' and decreases to 14 when Might is increased; Might total shows 12 for a Human", async () => {
    const user = setup();

    expect(screen.getByText('Points: 15')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Increase MIG' }));

    expect(screen.getByText('Points: 14')).toBeInTheDocument();

    const row = document.querySelector('[data-attr="mig"]');
    expect(row).not.toBeNull();
    expect(within(row as HTMLElement).getByText('12')).toBeInTheDocument();
  });

  test('changing culture to The Living Lands changes the background options and keeps a valid background selected', async () => {
    const user = setup();

    const background = screen.getByLabelText('Background') as HTMLSelectElement;
    const before = Array.from(background.options).map((option) => option.value);

    const livingLands = DATA.cultures.find((culture) => culture.name === 'The Living Lands');
    expect(livingLands).toBeDefined();
    await user.selectOptions(screen.getByLabelText('Culture'), String(livingLands!.id));

    const after = screen.getByLabelText('Background') as HTMLSelectElement;
    expect(livingLands!.backgroundIds).toContain(Number(after.value));
    expect(Array.from(after.options).map((option) => option.value)).not.toEqual(before);
  });

  test('selecting class Paladin shows an Order select with 5 options; selecting Fighter hides it', async () => {
    const user = setup();

    const paladin = DATA.classes.find((klass) => klass.key === 'paladin');
    const fighter = DATA.classes.find((klass) => klass.key === 'fighter');
    expect(paladin).toBeDefined();
    expect(fighter).toBeDefined();

    await user.selectOptions(screen.getByLabelText('Class'), String(paladin!.id));

    const order = screen.getByLabelText('Order') as HTMLSelectElement;
    expect(order.options.length).toBe(5);

    await user.selectOptions(screen.getByLabelText('Class'), String(fighter!.id));

    expect(screen.queryByLabelText('Order')).not.toBeInTheDocument();
  });

  test('endurance for a new Barbarian at level 1 reads 48', () => {
    setup();

    const region = screen.getByRole('region', { name: 'Stats at level 1' });
    expect(within(region).getByText('48')).toBeInTheDocument();
  });

  test('the name input rejects more than 32 characters', async () => {
    const user = setup();

    const name = screen.getByLabelText('Name') as HTMLInputElement;
    await user.type(name, 'a'.repeat(40));

    expect(name.value).toHaveLength(32);
  });

  test("focusing the Race select shows that race's ability name in the detail panel", () => {
    setup();

    fireEvent.focus(screen.getByLabelText('Race'));

    const details = screen.getByRole('region', { name: 'Details' });
    expect(within(details).getByText('Fighting Spirit')).toBeInTheDocument();
  });

  test('focusing the Culture select shows its attribute bonus in the detail panel', () => {
    setup();

    fireEvent.focus(screen.getByLabelText('Culture'));

    const details = screen.getByRole('region', { name: 'Details' });
    expect(within(details).getByText('Aedyr')).toBeInTheDocument();
    expect(within(details).getByText('+1 Resolve')).toBeInTheDocument();
    expect(within(details).getByText(/largest and most powerful force/)).toBeInTheDocument();
  });

  test("focusing the Background select shows that background's description in the detail panel", () => {
    setup();

    const select = screen.getByLabelText('Background') as HTMLSelectElement;
    fireEvent.focus(select);
    const background = DATA.backgrounds.find((item) => item.id === Number(select.value));
    expect(background).toBeDefined();

    const details = screen.getByRole('region', { name: 'Details' });
    expect(within(details).getByText(background!.description)).toBeInTheDocument();
  });

  test("focusing the Class select shows that class's description in the detail panel", () => {
    setup();

    const select = screen.getByLabelText('Class') as HTMLSelectElement;
    fireEvent.focus(select);
    const klass = DATA.classes.find((item) => item.id === Number(select.value));
    expect(klass).toBeDefined();

    const details = screen.getByRole('region', { name: 'Details' });
    expect(within(details).getByText(klass!.description)).toBeInTheDocument();
  });

  test('changing the Race select leaves the detail panel on the new race', async () => {
    const user = setup();
    const target = DATA.races.filter((item) => item.playable)[1];
    expect(target).toBeDefined();

    await user.selectOptions(screen.getByLabelText('Race'), String(target.id));

    const details = screen.getByRole('region', { name: 'Details' });
    expect(within(details).getByRole('heading', { name: target.name })).toBeInTheDocument();
  });

  test('changing the Culture select leaves the detail panel on the new culture', async () => {
    const user = setup();
    const target = DATA.cultures.find((item) => item.name === 'The Living Lands');
    expect(target).toBeDefined();

    await user.selectOptions(screen.getByLabelText('Culture'), String(target!.id));

    const details = screen.getByRole('region', { name: 'Details' });
    expect(within(details).getByRole('heading', { name: target!.name })).toBeInTheDocument();
  });

  test('changing the Background select leaves the detail panel on the new background', async () => {
    const user = setup();
    const target = DATA.backgrounds.find((item) => item.name === 'Hunter');
    expect(target).toBeDefined();

    await user.selectOptions(screen.getByLabelText('Background'), String(target!.id));

    const details = screen.getByRole('region', { name: 'Details' });
    expect(within(details).getByRole('heading', { name: target!.name })).toBeInTheDocument();
    expect(within(details).getByText(target!.description)).toBeInTheDocument();
  });

  test('changing the Class select leaves the detail panel on the new class', async () => {
    const user = setup();
    const target = DATA.classes.find((item) => item.key === 'monk');
    expect(target).toBeDefined();

    await user.selectOptions(screen.getByLabelText('Class'), String(target!.id));

    const details = screen.getByRole('region', { name: 'Details' });
    expect(within(details).getByRole('heading', { name: target!.name })).toBeInTheDocument();
    expect(within(details).getByText(target!.description)).toBeInTheDocument();
  });

  test('each select shows a compact preview line for the current choice', () => {
    setup();

    expect(document.querySelector('[data-preview="race"]')).toHaveTextContent(
      '+1 Might, +1 Resolve · Fighting Spirit',
    );
    expect(document.querySelector('[data-preview="culture"]')).toHaveTextContent(
      '+1 Resolve · Backgrounds: Aristocrat, Clergy, Colonist',
    );
    expect(document.querySelector('[data-preview="background"]')).toHaveTextContent('+2 Lore');
    const classLine = document.querySelector('[data-preview="class"]');
    expect(classLine).toHaveTextContent('Accuracy 25 · Deflection 15 · Endurance 16/level');
    expect(classLine).toHaveTextContent('Skills: +2 Athletics, +1 Survival');
  });

  test('preview lines follow a changed class choice', async () => {
    const user = setup();

    await user.selectOptions(screen.getByLabelText('Class'), '6');

    const classLine = document.querySelector('[data-preview="class"]');
    expect(classLine).toHaveTextContent('Accuracy 30 · Deflection 25 · Endurance 14/level');
    expect(classLine).toHaveTextContent('Skills: +1 Stealth, +1 Athletics, +1 Survival');
  });
});
