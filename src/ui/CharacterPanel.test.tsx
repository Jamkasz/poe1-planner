// @vitest-environment jsdom
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, test } from 'vitest';
import App from './App';
import { DATA } from '../data';

function setup() {
  const user = userEvent.setup();
  render(<App />);
  return user;
}

/** Focus the field again after the pick settled, as a user returning to it, and return its card. */
async function readField(label: string) {
  await act(async () => { await new Promise((resolve) => setTimeout(resolve, 350)); });
  const field = screen.getByLabelText(label);
  act(() => { field.blur(); field.focus(); });
  return screen.getByRole('region', { name: 'Entry details' });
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

  test('changing culture to The Living Lands rebuilds the background list to that culture only', async () => {
    const user = setup();

    const livingLands = DATA.cultures.find((culture) => culture.name === 'The Living Lands');
    expect(livingLands).toBeDefined();
    await user.click(screen.getByLabelText('Culture'));
    await user.click(screen.getByRole('option', { name: new RegExp(livingLands!.name) }));

    const background = screen.getByLabelText('Background');
    await user.click(background);

    const list = screen.getByRole('listbox', { name: 'Background' });
    expect(within(list).getAllByRole('option').map((option) => option.id)).toEqual(
      livingLands!.backgroundIds.map((id) => `character-background-option-${id}`),
    );
    expect(within(list).getByText(`Backgrounds for ${livingLands!.name}`)).toBeInTheDocument();

    const first = DATA.backgrounds.find((item) => item.id === livingLands!.backgroundIds[0]);
    expect(first).toBeDefined();
    expect(background).toHaveTextContent(first!.name);
  });

  test('changing culture after picking a foreign background resets it to the new culture first', async () => {
    const user = setup();

    await user.click(screen.getByLabelText('Background'));
    await user.click(screen.getByRole('option', { name: /Slave/ }));
    expect(screen.getByLabelText('Background')).toHaveTextContent('Slave');

    const livingLands = DATA.cultures.find((culture) => culture.name === 'The Living Lands');
    expect(livingLands).toBeDefined();
    expect(livingLands!.backgroundIds).not.toContain(20);

    await user.click(screen.getByLabelText('Culture'));
    await user.click(screen.getByRole('option', { name: new RegExp(livingLands!.name) }));

    const first = DATA.backgrounds.find((item) => item.id === livingLands!.backgroundIds[0]);
    expect(first).toBeDefined();
    expect(screen.getByLabelText('Background')).toHaveTextContent(first!.name);
  });

  test('selecting class Paladin shows an Order picker with its playable options; selecting Fighter hides it', async () => {
    const user = setup();

    const paladin = DATA.classes.find((klass) => klass.key === 'paladin');
    const fighter = DATA.classes.find((klass) => klass.key === 'fighter');
    expect(paladin).toBeDefined();
    expect(fighter).toBeDefined();

    await user.click(screen.getByLabelText('Class'));
    await user.click(screen.getByRole('option', { name: new RegExp(paladin!.name) }));

    const order = screen.getByRole('combobox', { name: 'Order' });
    await user.click(order);
    const playable = paladin!.sub!.options.filter((option) => option.playable);
    const orderList = screen.getByRole('listbox', { name: 'Order' });
    expect(within(orderList).getAllByRole('option')).toHaveLength(playable.length);
    await user.click(order);

    await user.click(screen.getByLabelText('Class'));
    await user.click(screen.getByRole('option', { name: new RegExp(fighter!.name) }));

    expect(screen.queryByRole('combobox', { name: 'Order' })).not.toBeInTheDocument();
  });

  test('a Druid Spirit Form picker shows each playable form with its wiki emblem', async () => {
    const user = setup();

    const druid = DATA.classes.find((klass) => klass.key === 'druid');
    expect(druid).toBeDefined();

    await user.click(screen.getByLabelText('Class'));
    await user.click(screen.getByRole('option', { name: new RegExp(druid!.name) }));

    await user.click(screen.getByRole('combobox', { name: 'Spirit Form' }));
    for (const option of druid!.sub!.options.filter((entry) => entry.playable)) {
      const row = screen.getByRole('option', { name: new RegExp(option.name) });
      expect(option.icon).toBeTruthy();
      expect(row.querySelector('img')).toHaveAttribute('src', './icons/' + option.icon);
    }

    await user.click(screen.getByRole('option', { name: /Wolf/ }));

    expect(screen.getByRole('combobox', { name: 'Spirit Form' })).toHaveTextContent('Wolf');
  });

  test('a Priest Deity picker shows each deity with its wiki symbol and lore', async () => {
    const user = setup();

    const priest = DATA.classes.find((klass) => klass.key === 'priest');
    expect(priest).toBeDefined();

    await user.click(screen.getByLabelText('Class'));
    await user.click(screen.getByRole('option', { name: new RegExp(priest!.name) }));
    // The pick opens no card; each deity row opens its own card as it is pointed at.
    expect(screen.queryByRole('region', { name: 'Entry details' })).toBeNull();

    expect(screen.getByRole('combobox', { name: /^Deity/ })).toHaveTextContent(/^Deity$/);
    const picker = document.getElementById('character-sub') as HTMLElement;
    await user.click(picker);

    for (const option of priest!.sub!.options.filter((entry) => entry.playable)) {
      const row = screen.getByRole('option', { name: new RegExp('^' + option.name) });
      expect(option.icon, option.name).toBe('deity-' + option.name.toLowerCase() + '.png');
      expect(row.querySelector('img')).toHaveAttribute('src', './icons/' + option.icon);
    }

    await user.hover(screen.getByRole('option', { name: /^Berath/ }));
    expect(screen.getByRole('region', { name: 'Entry details' })).toHaveTextContent('god of death, doors, and the wheel of reincarnation');
    expect(screen.getByRole('region', { name: 'Entry details' })).toHaveTextContent('Wiki');

    await user.hover(screen.getByRole('option', { name: /^Magran/ }));
    expect(screen.getByRole('region', { name: 'Entry details' })).toHaveTextContent('goddess of war, fire and trials');

    await user.hover(screen.getByRole('option', { name: /^Wael/ }));
    expect(screen.getByRole('region', { name: 'Entry details' })).toHaveTextContent('patron of dreams, secrets, mysteries');

    // Picking a deity shows it in the field and its symbol beside it.
    await user.click(screen.getByRole('option', { name: /^Skaen/ }));
    expect(screen.getByRole('combobox', { name: /^Deity/ })).toHaveTextContent(/^Skaen$/);
    const field = document.getElementById('character-sub') as HTMLElement;
    expect(field.querySelector('img')).toHaveAttribute('src', './icons/deity-skaen.png');
  });

  test('a paladin order details its two order-only talents, and orders keep a bare icon slot', async () => {
    const user = setup();

    const paladin = DATA.classes.find((klass) => klass.key === 'paladin');
    expect(paladin).toBeDefined();

    await user.click(screen.getByLabelText('Class'));
    await user.click(screen.getByRole('option', { name: new RegExp(paladin!.name) }));

    const picker = document.getElementById('character-sub') as HTMLElement;
    await user.click(picker);
    for (const option of paladin!.sub!.options.filter((entry) => entry.playable)) {
      expect(option.icon, option.name).toBeUndefined();
      const row = screen.getByRole('option', { name: new RegExp('^' + option.name) });
      expect(row.querySelector('[data-empty]')).not.toBeNull();
    }

    const details = screen.getByRole('region', { name: 'Entry details' });
    const expected: [string, string, string][] = [
      ['Bleak Walkers', 'Remember Rakhan Field: +25% Corrode damage', 'The Black Path'],
      ['Darcozzi Paladini', 'Fires of Darcozzi Palace: +5 Damage Reduction (DR) vs Freeze', 'Inspiring Liberation'],
      ['Goldpact Knights', 'Bond of Duty: Immunity: Charmed, Dominated, Confused', 'Enduring Flames'],
      ['Kind Wayfarers', 'Strange Mercy: Allied AoE: +35 Endurance (base)', 'The Sword and the Shepherd'],
      ['The Shieldbearers of St. Elcga', 'Shielding Flames: Allied AoE: +10 Deflection', 'Shielding Touch'],
    ];
    for (const [orderName, firstTalent, secondTalent] of expected) {
      await user.hover(screen.getByRole('option', { name: new RegExp('^' + orderName) }));
      expect(details).toHaveTextContent('Order talents:');
      expect(details).toHaveTextContent(firstTalent);
      expect(details).toHaveTextContent(secondTalent);
      expect(details).toHaveTextContent('Wiki');
    }
  });

  test('a deity row the list opens on shows its lore after the list closes', async () => {
    const user = setup();

    await user.click(screen.getByLabelText('Class'));
    await user.click(screen.getByRole('option', { name: /Priest/ }));
    const picker = document.getElementById('character-sub') as HTMLElement;
    await user.click(picker);
    // The list opens on its first row, which is shown without being chosen.
    await user.click(screen.getByRole('option', { name: /^Berath/ }));
    await user.click(picker);

    const details = screen.getByRole('region', { name: 'Entry details' });
    expect(details).toHaveTextContent('god of death, doors, and the wheel of reincarnation');
    expect(details).toHaveTextContent('Wiki');
  });

  test('a form chosen later adds its effect to Granted, and an unchosen form adds nothing', async () => {
    const user = setup();
    // The label is attached to the field, so its name reads "Spirit Form" plus the current form.
    const form = () => screen.getByRole('combobox', { name: /^Spirit Form/ });
    const nameWhileClosed = () => {
      const field = form();
      // The closed field's text is its label and, once chosen, the form inside it.
      expect(field).toHaveAttribute('aria-expanded', 'false');
      const text = field.textContent ?? '';
      // A list that opens from a row shows the row's short label and closes at once when moved.
      return text
        .replace('Spirit Shift', '')
        .replace('Spirit Form', '')
        .trim();
    };

    await user.click(screen.getByLabelText('Class'));
    await user.click(screen.getByRole('option', { name: /Druid/ }));
    // The form field is there at once, and picking the class gives it no form to show.
    expect(nameWhileClosed()).toBe('');
    // An unchosen form adds nothing to Granted, so level 1 has no Granted section at all.
    expect(screen.queryByRole('heading', { name: 'Granted at this level' })).not.toBeInTheDocument();

    await user.click(form());
    await user.click(screen.getByRole('option', { name: /Bear/ }));

    // A level 1 druid's form effect is a level 1 grant, so it appears at level 1 once chosen.
    expect(nameWhileClosed()).toMatch(/^Bear$/);
    const granted = screen
      .getByRole('heading', { name: 'Granted at this level' })
      .closest('section') as HTMLElement;
    expect(within(granted).getByText('Bear Terrifying Roar')).toBeInTheDocument();
    expect(within(granted).queryByText('Knock Down')).not.toBeInTheDocument();
  });

  test('pointing at a Spirit Form shows its lore line and what it grants', async () => {
    const user = setup();

    await user.click(screen.getByLabelText('Class'));
    await user.click(screen.getByRole('option', { name: /Druid/ }));
    // With no form chosen the picker only matches its label, so open it by its id.
    const picker = document.getElementById('character-sub') as HTMLElement;
    await user.click(picker);
    // With no form chosen no row is picked yet, so pick the first row to give it a value.
    await user.click(screen.getAllByRole('option')[0]);
    await user.click(picker);

    await user.hover(screen.getByRole('option', { name: /Bear/ }));

    const details = screen.getByRole('region', { name: 'Entry details' });
    expect(details).toHaveTextContent("natural connection to the bear");
    expect(details).toHaveTextContent('Grants Bear Terrifying Roar: Foe AoE: Frightened for 10.0 sec at level 1');
    expect(details).toHaveTextContent('Wiki');

    await user.hover(screen.getByRole('option', { name: /Wolf/ }));

    expect(details).toHaveTextContent('knock enemies Prone');
    expect(details).toHaveTextContent('Grants Knock Down: Foe Target: 0.1m Push');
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

  test("opening the Race field shows that race's ability name in the detail panel", async () => {
    const user = setup();

    await user.click(screen.getByLabelText('Race'));

    const details = screen.getByRole('region', { name: 'Entry details' });
    expect(within(details).getByText('Fighting Spirit')).toBeInTheDocument();
  });

  test('opening the Culture field shows its attribute bonus in the detail panel', async () => {
    const user = setup();

    await user.click(screen.getByLabelText('Culture'));

    const details = screen.getByRole('region', { name: 'Entry details' });
    expect(within(details).getByText('Aedyr')).toBeInTheDocument();
    expect(within(details).getByText('+1 Resolve')).toBeInTheDocument();
    expect(within(details).getByText(/largest and most powerful force/)).toBeInTheDocument();
  });

  test("opening the Background field shows that background's description in the detail panel", async () => {
    const user = setup();

    const trigger = screen.getByLabelText('Background');
    const name = trigger.querySelector('.pfield-name')?.textContent;
    const background = DATA.backgrounds.find((item) => item.name === name);
    expect(background).toBeDefined();

    await user.click(trigger);

    const details = screen.getByRole('region', { name: 'Entry details' });
    expect(within(details).getByText(background!.description)).toBeInTheDocument();
  });

  test("opening the Class field shows that class's description in the detail panel", async () => {
    const user = setup();

    const trigger = screen.getByLabelText('Class');
    const name = trigger.querySelector('.pfield-name')?.textContent;
    const klass = DATA.classes.find((item) => item.name === name);
    expect(klass).toBeDefined();

    await user.click(trigger);

    const details = screen.getByRole('region', { name: 'Entry details' });
    expect(within(details).getByText(klass!.description)).toBeInTheDocument();
  });

  test('changing the Race field opens no card by itself, and the next focus reads the new race', async () => {
    const user = setup();
    const target = DATA.races.filter((item) => item.playable)[1];
    expect(target).toBeDefined();

    await user.click(screen.getByLabelText('Race'));
    await user.click(screen.getByRole('option', { name: new RegExp(target.name) }));

    expect(screen.queryByRole('region', { name: 'Entry details' })).toBeNull();
    const details = await readField('Race');
    expect(within(details).getByRole('heading', { name: target.name })).toBeInTheDocument();
  });

  test('changing the Culture field opens no card by itself, and the next focus reads the new culture', async () => {
    const user = setup();
    const target = DATA.cultures.find((item) => item.name === 'The Living Lands');
    expect(target).toBeDefined();

    await user.click(screen.getByLabelText('Culture'));
    await user.click(screen.getByRole('option', { name: new RegExp(target!.name) }));

    expect(screen.queryByRole('region', { name: 'Entry details' })).toBeNull();
    const details = await readField('Culture');
    expect(within(details).getByRole('heading', { name: target!.name })).toBeInTheDocument();
  });

  test('changing the Background field opens no card by itself, and the next focus reads the new background', async () => {
    const user = setup();
    const target = DATA.backgrounds.find((item) => item.name === 'Hunter');
    expect(target).toBeDefined();

    await user.click(screen.getByLabelText('Background'));
    await user.click(screen.getByRole('option', { name: new RegExp(target!.name) }));

    expect(screen.queryByRole('region', { name: 'Entry details' })).toBeNull();
    const details = await readField('Background');
    expect(within(details).getByRole('heading', { name: target!.name })).toBeInTheDocument();
    expect(within(details).getByText(target!.description)).toBeInTheDocument();
  });

  test('changing the Class field opens no card by itself, and the next focus reads the new class', async () => {
    const user = setup();
    const target = DATA.classes.find((item) => item.key === 'monk');
    expect(target).toBeDefined();

    await user.click(screen.getByLabelText('Class'));
    await user.click(screen.getByRole('option', { name: new RegExp(target!.name) }));

    expect(screen.queryByRole('region', { name: 'Entry details' })).toBeNull();
    const details = await readField('Class');
    expect(within(details).getByRole('heading', { name: target!.name })).toBeInTheDocument();
    expect(within(details).getByText(target!.description)).toBeInTheDocument();
  });

  test('each character field has an accessible name and a bonus description', () => {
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
    const details = await readField('Race');
    expect(within(details).getByRole('heading', { name: 'Human' })).toBeInTheDocument();
  });

  test('Culture and Background rows show their emblems', async () => {
    const user = setup();

    for (const field of ['Culture', 'Background']) {
      const trigger = screen.getByLabelText(field) as HTMLElement;
      expect(trigger.querySelector('.opt-ico img')).not.toBeNull();
      expect(trigger.querySelector('.ico-empty')).toBeNull();

      await user.click(trigger);
      const list = screen.getByRole('listbox', { name: field });
      const rows = list.querySelectorAll('.opt');
      expect(rows.length).toBeGreaterThan(0);
      expect(list.querySelectorAll('.opt-ico img')).toHaveLength(rows.length);
      expect(list.querySelector('.ico-empty')).toBeNull();

      const details = screen.getByRole('region', { name: 'Entry details' });
      expect(details.querySelector('.info-card-head img')).not.toBeNull();
      expect(details.querySelector('.ico-empty')).toBeNull();

      await user.keyboard('{Escape}');
    }
  });

  test('on a 720 px phone the inline preview shows the emblem', async () => {
    const original = window.matchMedia;
    Object.defineProperty(window, 'matchMedia', {
      configurable: true,
      value: (query: string) => ({
        matches: query === '(max-width: 720px)',
        media: query,
        onchange: null,
        addListener: () => {},
        removeListener: () => {},
        addEventListener: () => {},
        removeEventListener: () => {},
        dispatchEvent: () => false,
      }),
    });
    try {
      const user = setup();
      await user.click(screen.getByLabelText('Culture'));
      await user.keyboard('{ArrowDown}');

      const list = screen.getByRole('listbox', { name: 'Culture' });
      const inline = list.querySelector('.inline') as HTMLElement | null;
      expect(inline).not.toBeNull();
      expect(inline?.querySelector('.ico-empty')).toBeNull();

      const next = DATA.cultures[1];
      expect(next).toBeDefined();
      expect(inline?.querySelector('img')?.getAttribute('src')).toBe(`./icons/${next!.icon}`);
      expect(next!.icon).not.toBe('');
    } finally {
      if (original) Object.defineProperty(window, 'matchMedia', { value: original, configurable: true });
      else Object.defineProperty(window, 'matchMedia', { value: undefined, configurable: true });
    }
  });

  test('on a 720 px phone, two taps on a different class ask before committing and keep the class until confirmed', async () => {
    const original = window.matchMedia;
    Object.defineProperty(window, 'matchMedia', {
      configurable: true,
      value: (query: string) => ({
        matches: query === '(max-width: 720px)',
        media: query,
        onchange: null,
        addListener: () => {},
        removeListener: () => {},
        addEventListener: () => {},
        removeEventListener: () => {},
        dispatchEvent: () => false,
      }),
    });
    try {
      const user = setup();
      await user.click(screen.getByRole('button', { name: 'Pick Frenzy' }));

      const trigger = screen.getByLabelText('Class');
      await user.click(trigger);

      const fighter = () => screen.getByRole('option', { name: /Fighter/ });
      fireEvent.click(fighter());
      expect(trigger).toHaveTextContent('Barbarian');

      fireEvent.click(fighter());

      const heading = screen.getByRole('heading', { name: 'Change class?' });
      expect(heading.closest('dialog')).toHaveAttribute('open');
      expect(trigger).toHaveTextContent('Barbarian');

      await user.click(screen.getByRole('button', { name: 'Change class' }));

      expect(trigger).toHaveTextContent('Fighter');
      expect(screen.getByRole('status')).toHaveTextContent('Removed: Level 1 Frenzy');
    } finally {
      if (original) Object.defineProperty(window, 'matchMedia', { value: original, configurable: true });
      else Object.defineProperty(window, 'matchMedia', { value: undefined, configurable: true });
    }
  });

  test('the class-change dialog returns focus to the Class button on cancel and on confirm', async () => {
    const user = setup();
    await user.click(screen.getByRole('button', { name: 'Pick Frenzy' }));
    const trigger = screen.getByLabelText('Class');
    const fighter = () => screen.getByRole('option', { name: /Fighter/ });

    await user.click(trigger);
    fireEvent.click(fighter());
    expect(screen.getByRole('heading', { name: 'Change class?' })).toBeInTheDocument();
    await user.click(within(document.querySelector('dialog.confirm') as HTMLElement).getByRole('button', { name: 'Cancel' }));
    await waitFor(() => expect(trigger).toHaveFocus());

    await user.click(trigger);
    fireEvent.click(fighter());
    await user.click(within(document.querySelector('dialog.confirm') as HTMLElement).getByRole('button', { name: 'Change class' }));
    await waitFor(() => expect(trigger).toHaveFocus());
  });
});
