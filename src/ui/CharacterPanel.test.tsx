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

  test("focusing the Race field shows that race's ability name in the detail panel", () => {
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

  test('changing the Race field leaves the detail panel on the new race', async () => {
    const user = setup();
    const target = DATA.races.filter((item) => item.playable)[1];
    expect(target).toBeDefined();

    await user.click(screen.getByLabelText('Race'));
    await user.click(screen.getByRole('option', { name: new RegExp(target.name) }));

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

  test('each character select has an accessible name and a bonus description', () => {
    setup();

    const expectations: [string, string, string][] = [
      ['Race', 'character-race-bonus', 'Racial bonus: +1 Might, +1 Resolve. Ability: Fighting Spirit.'],
      ['Culture', 'character-culture-bonus', 'Culture bonus: +1 Resolve. Backgrounds: Aristocrat, Clergy, Colonist.'],
      ['Background', 'character-background-bonus', 'Skill bonus: +2 Lore.'],
      [
        'Class',
        'character-class-bonus',
        'Accuracy 25, deflection 15, endurance 16 per level. Skill bonus: +2 Athletics, +1 Survival.',
      ],
    ];

    for (const [label, id, description] of expectations) {
      const select = screen.getByLabelText(label);
      expect(select).toHaveAccessibleName(label);
      expect(select).toHaveAttribute('aria-describedby', id);
      expect(document.getElementById(id)).toHaveTextContent(description);
    }
  });

  test('the Race list shows all 13 playable races in data order, in 6 groups', async () => {
    const user = setup();
    await user.click(screen.getByLabelText('Race'));

    const list = screen.getByRole('listbox', { name: 'Race' });
    const options = within(list).getAllByRole('option');
    expect(options).toHaveLength(13);
    expect(options.map((option) => option.id)).toEqual(
      DATA.races.filter((item) => item.playable).map((item) => `character-race-option-${item.id}`),
    );

    const groups = Array.from(list.querySelectorAll('.grp')).map((node) => node.textContent);
    expect(groups).toEqual(['Human', 'Elf', 'Dwarf', 'Aumaua', 'Orlan', 'Godlike']);
  });

  test('Race rows show their effect line and mark the current race', async () => {
    const user = setup();
    await user.click(screen.getByLabelText('Race'));

    const human = screen.getByRole('option', { name: /Human/ });
    expect(human).toHaveAttribute('aria-selected', 'true');
    expect(human).toHaveTextContent('+1 Might, +1 Resolve');
    expect(human).toHaveTextContent('current');

    const woodElf = screen.getByRole('option', { name: /Wood Elf/ });
    expect(woodElf).toHaveAttribute('aria-selected', 'false');
    expect(woodElf).toHaveTextContent('+1 Dexterity, +1 Perception');
  });

  test('choosing a race closes the list, shows it on the trigger and keeps focus there', async () => {
    const user = setup();
    const trigger = screen.getByLabelText('Race');
    await user.click(trigger);

    await user.click(screen.getByRole('option', { name: /Wood Elf/ }));

    expect(screen.queryByRole('listbox')).not.toBeInTheDocument();
    expect(trigger).toHaveTextContent('Wood Elf');
    expect(trigger).toHaveAttribute('aria-expanded', 'false');
    expect(trigger).toHaveFocus();
  });

  test('Escape closes the Race list, returns focus to the trigger and keeps the old race', async () => {
    const user = setup();
    const trigger = screen.getByLabelText('Race');
    await user.click(trigger);

    await user.keyboard('{Escape}');

    expect(screen.queryByRole('listbox')).not.toBeInTheDocument();
    expect(trigger).toHaveFocus();
    expect(trigger).toHaveTextContent('Human');
  });

  test('Tab closes the Race list and moves focus to the next field', async () => {
    const user = setup();
    await user.click(screen.getByLabelText('Race'));
    expect(screen.getByRole('listbox')).toBeInTheDocument();

    await user.tab();

    expect(screen.queryByRole('listbox')).not.toBeInTheDocument();
    expect(document.activeElement).toBe(screen.getByLabelText('Culture'));
  });

  test('clicking outside the Race list closes it without changing the race', async () => {
    const user = setup();
    const trigger = screen.getByLabelText('Race');
    await user.click(trigger);
    expect(screen.getByRole('listbox')).toBeInTheDocument();

    fireEvent.pointerDown(document.body);

    expect(screen.queryByRole('listbox')).not.toBeInTheDocument();
    expect(trigger).toHaveTextContent('Human');
    const details = screen.getByRole('region', { name: 'Details' });
    expect(within(details).getByRole('heading', { name: 'Human' })).toBeInTheDocument();
  });
});
