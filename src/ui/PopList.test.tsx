// @vitest-environment jsdom
import { act, fireEvent, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, test, vi } from 'vitest';
import App from './App';
import PopList from './PopList';
import { DATA } from '../data';

const playableRaces = DATA.races.filter((item) => item.playable);

function setup() {
  const user = userEvent.setup();
  render(<App />);
  return user;
}

const originalWidth = window.innerWidth;
const originalHeight = window.innerHeight;
const originalMatchMedia = window.matchMedia;

afterEach(() => {
  Object.defineProperty(window, 'innerWidth', { value: originalWidth, configurable: true });
  Object.defineProperty(window, 'innerHeight', { value: originalHeight, configurable: true });
  if (originalMatchMedia) {
    Object.defineProperty(window, 'matchMedia', { value: originalMatchMedia, configurable: true });
  } else {
    Object.defineProperty(window, 'matchMedia', { value: undefined, configurable: true });
  }
});

describe('PopList', () => {
  test('Down then Enter picks the second row and the detail panel follows it', async () => {
    const user = setup();
    const trigger = screen.getByLabelText('Race');
    trigger.focus();

    await user.keyboard('{ArrowDown}');

    expect(trigger).toHaveAttribute('aria-expanded', 'true');
    expect(trigger).toHaveFocus();
    expect(trigger).toHaveAttribute(
      'aria-activedescendant',
      `character-race-option-${playableRaces[1].id}`,
    );

    await user.keyboard('{Enter}');

    expect(trigger).toHaveTextContent(playableRaces[1].name);
    await act(async () => { await new Promise((resolve) => setTimeout(resolve, 350)); });
    act(() => { trigger.blur(); trigger.focus(); });
    const details = screen.getByRole('region', { name: 'Entry details' });
    expect(within(details).getByRole('heading', { name: playableRaces[1].name })).toBeInTheDocument();
  });

  test('a closed field previews its current entry on hover and on focus, once each', async () => {
    const user = userEvent.setup();
    const current = playableRaces[0];
    const onHover = vi.fn();
    render(
      <PopList
        id="probe-race"
        label="Probe race"
        groups={[{ items: playableRaces.slice(0, 3).map((race) => ({
          id: race.id,
          inspectable: { icon: '', name: race.name, lines: [], description: '', wiki: null },
        })) }]}
        value={current.id}
        onPick={() => {}}
        onHover={onHover}
      />,
    );
    const trigger = screen.getByRole('combobox');

    fireEvent.pointerEnter(trigger, { pointerType: 'mouse' });
    expect(onHover).toHaveBeenCalledTimes(1);
    expect(onHover.mock.calls[0][0].item).toMatchObject({ name: current.name });

    fireEvent.pointerLeave(trigger, { pointerType: 'mouse' });
    expect(onHover).toHaveBeenCalledTimes(1);

    // jsdom fires a stray pointer enter on focus, so the test points again at the closed field.
    onHover.mockClear();
    fireEvent.pointerEnter(trigger, { pointerType: 'mouse' });
    expect(onHover).toHaveBeenCalledTimes(1);
    expect(onHover.mock.calls[0][0].item).toMatchObject({ name: current.name });
    const afterPreview = onHover.mock.calls.length;

    await user.click(trigger);
    expect(trigger).toHaveAttribute('aria-expanded', 'true');
    for (const call of onHover.mock.calls.slice(afterPreview)) {
      expect(call[0].item).toMatchObject({ name: current.name });
    }
  });

  test('focusing the closed Race field fills the side panel with the current entry', async () => {
    setup();
    const trigger = screen.getByLabelText('Race');
    fireEvent.focus(trigger);

    const details = screen.getByRole('region', { name: 'Entry details' });
    expect(within(details).getByRole('heading', { name: playableRaces[0].name })).toBeInTheDocument();
    expect(details).not.toHaveTextContent(/Hover or focus an entry/);
  });

  test('hovering the closed Culture field shows that entry', async () => {
    setup();
    const trigger = screen.getByLabelText('Culture');
    fireEvent.pointerEnter(trigger, { pointerType: 'mouse' });

    const aedyr = DATA.cultures.find((culture) => culture.name === 'Aedyr');
    const details = screen.getByRole('region', { name: 'Entry details' });
    expect(within(details).getByRole('heading', { name: aedyr!.name })).toBeInTheDocument();
  });

  test('type-ahead opens the list at Wood Elf and not Human', async () => {
    const user = setup();
    const trigger = screen.getByLabelText('Race');
    trigger.focus();

    await user.keyboard('wo');

    expect(trigger).toHaveAttribute('aria-expanded', 'true');
    expect(trigger).toHaveAttribute(
      'aria-activedescendant',
      `character-race-option-${playableRaces[1].id}`,
    );

    await user.keyboard('{Enter}');
    expect(trigger).toHaveTextContent('Wood Elf');
  });

  test('Home and End move to the ends, and the arrows do not wrap', async () => {
    const user = setup();
    const trigger = screen.getByLabelText('Race');
    trigger.focus();

    await user.keyboard('{End}');
    const last = playableRaces[playableRaces.length - 1];
    expect(trigger).toHaveAttribute('aria-activedescendant', `character-race-option-${last.id}`);

    await user.keyboard('{ArrowDown}');
    expect(trigger).toHaveAttribute('aria-activedescendant', `character-race-option-${last.id}`);

    await user.keyboard('{Home}');
    expect(trigger).toHaveAttribute(
      'aria-activedescendant',
      `character-race-option-${playableRaces[0].id}`,
    );

    await user.keyboard('{ArrowUp}');
    expect(trigger).toHaveAttribute(
      'aria-activedescendant',
      `character-race-option-${playableRaces[0].id}`,
    );
  });

  test('the polite status reads the active row name and its effect line', async () => {
    const user = setup();
    const trigger = screen.getByLabelText('Race');
    trigger.focus();

    await user.keyboard('{ArrowDown}');

    const wrap = trigger.parentElement as HTMLElement;
    expect(within(wrap).getByRole('status')).toHaveTextContent(
      `${playableRaces[1].name}. +1 Dexterity, +1 Perception.`,
    );

    const firstStatus = within(wrap).getByRole('status');
    await user.keyboard('{ArrowDown}');
    const secondStatus = within(wrap).getByRole('status');
    expect(secondStatus).not.toBe(firstStatus);
    expect(secondStatus).toHaveTextContent(playableRaces[2].name);

    await user.keyboard('{End}');
    const lastStatus = within(wrap).getByRole('status');
    const lastText = lastStatus.textContent;

    await user.keyboard('{ArrowDown}');

    expect(within(wrap).getByRole('status')).toBe(lastStatus);
    expect(lastStatus).toHaveTextContent(lastText ?? '');

    await user.keyboard('{Escape}');
    expect(within(wrap).queryByRole('status')).toBeNull();
  });

  test('opening by click keeps the panel still and only a real move calls onHover', async () => {
    const user = userEvent.setup();
    const onHover = vi.fn();
    const groups = [
      {
        items: playableRaces.slice(0, 3).map((race) => ({
          id: race.id,
          inspectable: {
            icon: '',
            name: race.name,
            lines: [],
            description: '',
            wiki: null,
          },
        })),
      },
    ];
    render(
      <PopList
        id="probe-race"
        label="Probe race"
        groups={groups}
        value={playableRaces[0].id}
        onPick={() => {}}
        onHover={onHover}
      />,
    );
    const trigger = screen.getByRole('combobox');
    trigger.focus();
    onHover.mockClear();

    await user.click(trigger);

    expect(trigger).toHaveAttribute('aria-expanded', 'true');
    // The only call may come from the closed field's own preview, never from opening the list.
    for (const call of onHover.mock.calls) {
      expect(call[0].item).toMatchObject({ name: playableRaces[0].name });
    }
    onHover.mockClear();

    await user.keyboard('{ArrowDown}');

    expect(onHover).toHaveBeenCalledTimes(1);
    expect(onHover.mock.calls[0][0].item).toMatchObject({ name: playableRaces[1].name });
  });

  test('type-ahead wraps to the first matching row from the top', async () => {
    const user = setup();
    const raceTrigger = screen.getByLabelText('Race');
    raceTrigger.focus();

    await user.keyboard('{End}');
    await user.keyboard('w');

    const woodElf = playableRaces.find((race) => race.name === 'Wood Elf');
    expect(woodElf).toBeDefined();
    expect(raceTrigger).toHaveAttribute(
      'aria-activedescendant',
      `character-race-option-${woodElf!.id}`,
    );

    await user.keyboard('{Escape}');

    const aedyr = DATA.cultures.find((culture) => culture.name === 'Aedyr');
    expect(aedyr).toBeDefined();
    const cultureTrigger = screen.getByLabelText('Culture');
    cultureTrigger.focus();

    await user.keyboard('{End}');
    await user.keyboard('a');

    expect(cultureTrigger).toHaveAttribute(
      'aria-activedescendant',
      `character-culture-option-${aedyr!.id}`,
    );
  });

  test('the open list exposes stable ids, aria-expanded and aria-activedescendant', async () => {
    const user = setup();
    const trigger = screen.getByLabelText('Race');

    await user.click(trigger);

    const list = screen.getByRole('listbox', { name: 'Race' });
    expect(trigger).toHaveAttribute('aria-expanded', 'true');
    expect(trigger).toHaveAttribute('aria-haspopup', 'listbox');
    expect(trigger).toHaveAttribute('aria-controls', list.id);
    expect(trigger.parentElement).toHaveClass('open');
    expect(trigger).toHaveAttribute(
      'aria-activedescendant',
      `character-race-option-${playableRaces[0].id}`,
    );

    const options = within(list).getAllByRole('option');
    expect(options.map((option) => option.id)).toEqual(
      playableRaces.map((item) => `character-race-option-${item.id}`),
    );
    expect(options.filter((option) => option.getAttribute('aria-selected') === 'true')).toHaveLength(1);

    await user.keyboard('{Escape}');
    expect(trigger.parentElement).not.toHaveClass('open');
  });

  test('the sheet scrolls a bottom row and its inline preview into view', async () => {
    const user = setup();
    const trigger = screen.getByLabelText('Race');
    await user.click(trigger);

    const list = screen.getByRole('listbox', { name: 'Race' });
    Object.defineProperty(list, 'clientHeight', { configurable: true, value: 300 });

    const offsetTop = Object.getOwnPropertyDescriptor(HTMLElement.prototype, 'offsetTop');
    const offsetHeight = Object.getOwnPropertyDescriptor(HTMLElement.prototype, 'offsetHeight');
    Object.defineProperty(HTMLElement.prototype, 'offsetTop', {
      configurable: true,
      get(this: HTMLElement) {
        return this.id === `character-race-option-${playableRaces[1].id}` ? 260 : 0;
      },
    });
    Object.defineProperty(HTMLElement.prototype, 'offsetHeight', {
      configurable: true,
      get(this: HTMLElement) {
        if (this.classList.contains('inline')) return 200;
        if (this.classList.contains('opt')) return 40;
        return 0;
      },
    });

    try {
      await user.keyboard('{ArrowDown}');
      expect(list.scrollTop).toBe(200);
    } finally {
      if (offsetTop) Object.defineProperty(HTMLElement.prototype, 'offsetTop', offsetTop);
      if (offsetHeight) Object.defineProperty(HTMLElement.prototype, 'offsetHeight', offsetHeight);
    }
  });

  test('on a phone the first tap previews and the second tap chooses', async () => {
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
    const user = setup();
    const trigger = screen.getByLabelText('Race');
    await user.click(trigger);

    expect(screen.getByRole('listbox', { name: 'Race' }).querySelector('li.inline')).toBeNull();

    const woodElf = screen.getByRole('option', { name: new RegExp(playableRaces[1].name) });
    fireEvent.click(woodElf);

    expect(screen.getByRole('listbox', { name: 'Race' })).toBeInTheDocument();
    expect(trigger).toHaveTextContent('Human');
    expect(
      screen.getByRole('option', { name: new RegExp(playableRaces[1].name) }).nextElementSibling,
    ).toHaveClass('inline');

    fireEvent.click(screen.getByRole('option', { name: new RegExp(playableRaces[1].name) }));

    expect(screen.queryByRole('listbox')).not.toBeInTheDocument();
    expect(trigger).toHaveTextContent('Wood Elf');
  });

  test('the active row has its preview inline for the phone sheet', async () => {
    const user = setup();
    const trigger = screen.getByLabelText('Race');
    trigger.focus();
    await user.keyboard('{ArrowDown}');

    const option = screen.getByRole('option', { name: new RegExp(playableRaces[1].name) });
    const inline = option.nextElementSibling as HTMLElement;

    expect(inline).toHaveClass('inline');
    expect(inline).toHaveAttribute('aria-hidden', 'true');
    expect(inline.querySelector('.phone-detail')).not.toBeNull();
    expect(inline).toHaveTextContent('Distant Advantage');
  });

  test.each([
    { width: 360, height: 640, fieldBottom: 260 },
    { width: 768, height: 600, fieldBottom: 200 },
    { width: 1440, height: 900, fieldBottom: 140 },
  ])(
    'the open list stays inside a $width x $height viewport',
    async ({ width, height, fieldBottom }) => {
      Object.defineProperty(window, 'innerWidth', { value: width, configurable: true });
      Object.defineProperty(window, 'innerHeight', { value: height, configurable: true });
      const user = setup();
      const trigger = screen.getByLabelText('Race');
      trigger.getBoundingClientRect = () =>
        ({
          x: 0,
          y: fieldBottom - 32,
          width: 200,
          height: 32,
          top: fieldBottom - 32,
          right: 200,
          bottom: fieldBottom,
          left: 0,
          toJSON: () => ({}),
        }) as DOMRect;

      await user.click(trigger);

      const list = screen.getByRole('listbox', { name: 'Race' });
      const max = Number.parseFloat(list.style.maxHeight);
      expect(Number.isFinite(max)).toBe(true);
      expect(max).toBeLessThanOrEqual(480);
      expect(fieldBottom + 2 + max).toBeLessThanOrEqual(height);
    },
  );
});
