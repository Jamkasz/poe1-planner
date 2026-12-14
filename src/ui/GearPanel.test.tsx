// @vitest-environment jsdom
import { fireEvent, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import App from './App';
import { DATA } from '../data';
import { newBuild, newCharacter } from '../rules/build';
import { setGear } from '../rules/gear';
import { decodeBuild, encodeBuild } from '../rules/codec';

const first = (slot: string) => {
  const item = DATA.items.find((entry) => entry.slot === slot);
  if (!item) throw new Error('no item in ' + slot);
  return item;
};

async function openEquipment() {
  const user = userEvent.setup();
  render(<App />);
  await user.click(screen.getByRole('tab', { name: /equipment/i }));
  return user;
}

describe('the Equipment tab', () => {
  test('clicking Head opens a picker; typing filters the list; choosing an item shows it in the slot', async () => {
    const user = await openEquipment();
    const head = screen.getByRole('button', { name: /^Head,/i });
    await user.click(head);

    const dialog = screen.getByRole('dialog', { name: /head/i });
    expect(dialog).toHaveAttribute('open');
    const search = within(dialog).getByLabelText('Search');

    // The list holds only head items, and typing narrows it by name.
    const helmet = first('head');
    const firstWord = helmet.name.split(/\s+/)[0]!;
    await user.type(search, firstWord);
    const rows = within(dialog).getAllByRole('button', { name: new RegExp(helmet.name, 'i') });
    expect(rows.length).toBeGreaterThan(0);

    await user.click(rows[0]!);
    expect(screen.queryByRole('dialog')).toBeNull();
    const slot = screen.getAllByRole('button', { name: new RegExp('^Head, ' + helmet.name, 'i') })[0]!;
    expect(slot).toBeInTheDocument();
  });

  test('a Fire Godlike head slot is disabled and says why', async () => {
    const user = userEvent.setup();
    const clean = new URL(window.location.href);
    clean.hash = '';
    history.replaceState(null, '', clean.toString());
    render(<App />);
    // The race control opens a list of options named by the race.
    await user.click(screen.getByLabelText('Race'));
    const list = screen.getByRole('listbox', { name: 'Race' });
    await user.click(within(list).getByRole('option', { name: /fire godlike/i }));
    await user.click(screen.getByRole('tab', { name: /equipment/i }));

    const head = screen.getByRole('button', { name: /^Head,/i });
    expect(head).toHaveAttribute('aria-disabled', 'true');
    expect(head.className).toContain('is-off');
    expect(head.textContent).toMatch(/Godlike has no head slot/i);

    // A blocked slot is inert: pressing it opens nothing.
    await user.click(head);
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  test('the open tab is the only panel built, so Equipment shows with no Levels panel behind it', async () => {
    const user = await openEquipment();
    expect(screen.queryByRole('tabpanel', { name: /levels/i })).toBeNull();
    expect(screen.getByRole('tabpanel', { name: /equipment/i })).toBeInTheDocument();

    await user.click(screen.getByRole('tab', { name: /levels/i }));
    expect(screen.queryByRole('tabpanel', { name: /equipment/i })).toBeNull();
    expect(screen.getByRole('tabpanel', { name: /levels/i })).toBeInTheDocument();
  });

  test('Escape in the picker closes it and puts focus back on the slot', async () => {
    const user = await openEquipment();
    const head = screen.getByRole('button', { name: /^Head,/i });
    await user.click(head);
    expect(screen.getByRole('dialog', { name: /head/i })).toHaveAttribute('open');
    expect(within(screen.getByRole('dialog', { name: /head/i })).getByLabelText('Search')).toHaveFocus();

    // jsdom has no dialog Escape handling, so the cancel event a browser sends is fired by hand;
    // the panel's own cancel path is what closes the picker and returns the focus.
    fireEvent(screen.getByRole('dialog', { name: /head/i }), new Event('cancel', { cancelable: true }));
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(screen.getByRole('button', { name: /^Head,/i })).toHaveFocus();

    // Close does the same from the picker's own button.
    await user.click(screen.getByRole('button', { name: /^Head,/i }));
    await user.click(within(screen.getByRole('dialog', { name: /head/i })).getByRole('button', { name: /^close$/i }));
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(screen.getByRole('button', { name: /^Head,/i })).toHaveFocus();

    // With text in the search box, one Escape closes the picker instead of only clearing the text.
    await user.click(screen.getByRole('button', { name: /^Head,/i }));
    const box = within(screen.getByRole('dialog', { name: /head/i })).getByLabelText('Search');
    await user.type(box, 'helm');
    expect(box).toHaveValue('helm');
    await user.keyboard('{Escape}');
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(screen.getByRole('button', { name: /^Head,/i })).toHaveFocus();
  });

  test('a blocked off hand does not open a picker', async () => {
    const user = await openEquipment();
    await user.click(screen.getAllByRole('button', { name: /^Main hand,/i })[0]!);
    const dialog = screen.getByRole('dialog', { name: /main hand/i });
    const twoHand = first('weapon2h');
    await user.type(within(dialog).getByLabelText('Search'), twoHand.name.split(/\s+/)[0]!);
    const pick = within(dialog)
      .getAllByRole('button')
      .find((button) => (button.getAttribute('aria-label') ?? '').startsWith(twoHand.name + ','));
    if (!pick) throw new Error('the picker did not list ' + twoHand.name);
    await user.click(pick);

    const off = screen.getAllByRole('button', { name: /^Off hand,/i })[0]!;
    expect(off).toHaveAttribute('aria-disabled', 'true');
    await user.click(off);
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  test('a link naming an unknown item id opens with that slot empty and reports a gear removal', async () => {
    const URL_ID = 999999;
    const build = newBuild();
    // The gear record is written straight, because setGear refuses an id no item carries.
    build.slots[0]!.gear.body.head = URL_ID;
    const link = decodeURIComponent(await encodeBuild(build));

    const { build: back, removed } = await decodeBuild(link);
    expect(back.slots[0]!.gear.body.head).toBeNull();
    expect(removed).toEqual([{ level: 0, type: 'gear', name: String(URL_ID) }]);

    window.history.replaceState(null, '', '/#b=' + link);
    render(<App />);
    const user = userEvent.setup();
    await user.click(await screen.findByRole('tab', { name: /equipment/i }));
    expect(screen.getByRole('button', { name: /^Head, Empty/i })).toBeInTheDocument();
    const clean = new URL(window.location.href);
    clean.hash = '';
    history.replaceState(null, '', clean.toString());
  });

  test('a two-handed weapon clears the off hand and blocks it with a visible reason', async () => {
    const user = await openEquipment();
    const main = screen.getAllByRole('button', { name: /^Main hand,/i })[0]!;
    await user.click(main);
    const dialog = screen.getByRole('dialog', { name: /main hand/i });
    const twoHand = first('weapon2h');
    const words = twoHand.name.split(/\s+/).slice(0, 1).join(' ');
    await user.type(within(dialog).getByLabelText('Search'), words);
    const pick = within(dialog)
      .getAllByRole('button')
      .find((button) => (button.getAttribute('aria-label') ?? '').startsWith(twoHand.name + ','));
    if (!pick) throw new Error('the picker did not list ' + twoHand.name);
    await user.click(pick);

    const off = screen.getAllByRole('button', { name: /^Off hand,/i })[0]!;
    expect(off).toHaveAttribute('aria-disabled', 'true');
    expect(off.textContent).toMatch(/two-handed weapon/i);
  });

  test('an Island Aumaua sees three weapon sets, a Human two', async () => {
    const user = userEvent.setup();
    render(<App />);
    // A Human is the first race the panel offers.
    await user.click(screen.getByRole('tab', { name: /equipment/i }));
    expect(screen.getAllByRole('heading', { name: /^Weapon set \d+$/ })).toHaveLength(2);

    await user.click(screen.getByRole('tab', { name: /levels/i }));
    await user.click(screen.getByLabelText('Race'));
    await user.click(screen.getByRole('option', { name: /island aumaua/i }));
    await user.click(screen.getByRole('tab', { name: /equipment/i }));
    expect(screen.getAllByRole('heading', { name: /^Weapon set \d+$/ })).toHaveLength(3);
    expect(screen.getByRole('tab', { name: /equipment/i }).textContent).toMatch(/3 sets/);
  });

  test('the tab switch moves with the arrow keys and keeps one tab in the Tab order', async () => {
    const user = userEvent.setup();
    render(<App />);
    const levels = screen.getByRole('tab', { name: /levels/i });
    const equipment = screen.getByRole('tab', { name: /equipment/i });
    expect(levels).toHaveAttribute('aria-selected', 'true');
    expect(equipment).toHaveAttribute('tabindex', '-1');

    levels.focus();
    await user.keyboard('{ArrowRight}');
    expect(equipment).toHaveAttribute('aria-selected', 'true');
    expect(equipment).toHaveFocus();
    expect(levels).toHaveAttribute('tabindex', '-1');

    await user.keyboard('{ArrowLeft}');
    expect(levels).toHaveAttribute('aria-selected', 'true');
    expect(levels).toHaveFocus();
  });

  test('a picker search can be limited to unique items and cleared with Clear slot', async () => {
    const user = await openEquipment();
    const c = newCharacter();
    const head = setGear(c, 'head', first('head').id);
    expect(head.body.head).not.toBeNull();

    await user.click(screen.getByRole('button', { name: /^Waist,/i }));
    const dialog = screen.getByRole('dialog', { name: /waist/i });
    const unique = within(dialog).getByLabelText(/unique only/i);
    await user.click(unique);
    const names = within(dialog)
      .getAllByRole('button')
      .map((button) => button.getAttribute('aria-label') ?? '')
      .filter((label) => label.includes(','));
    expect(names.every((label) => DATA.items.some((item) => item.unique && label.startsWith(item.name + ',')))).toBe(true);

    await user.click(within(dialog).getByRole('button', { name: /clear slot/i }));
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  test('gear survives Copy link and reload', async () => {
    const build = newBuild();
    const character = build.slots[0]!;
    const head = setGear(character, 'head', first('head').id);
    character.gear = setGear({ ...character, gear: head }, 'waist', first('waist').id);
    const link = decodeURIComponent(await encodeBuild(build));
    window.history.replaceState(null, '', '/#b=' + link);

    render(<App />);
    const user = userEvent.setup();
    await user.click(await screen.findByRole('tab', { name: /equipment/i }));
    expect(screen.getByRole('button', { name: new RegExp('^Head, ' + first('head').name, 'i') })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: new RegExp('^Waist, ' + first('waist').name, 'i') })).toBeInTheDocument();
    const clean = new URL(window.location.href);
    clean.hash = '';
    history.replaceState(null, '', clean.toString());
  });
});
