// @vitest-environment jsdom
import { fireEvent, render, screen, within } from '@testing-library/react';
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
    const details = screen.getByRole('region', { name: 'Details' });
    expect(within(details).getByRole('heading', { name: playableRaces[1].name })).toBeInTheDocument();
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
    expect(onHover).not.toHaveBeenCalled();

    await user.keyboard('{ArrowDown}');

    expect(onHover).toHaveBeenCalledTimes(1);
    expect(onHover.mock.calls[0][0]).toMatchObject({ name: playableRaces[1].name });
  });

  test('the open list exposes stable ids, aria-expanded and aria-activedescendant', async () => {
    const user = setup();
    const trigger = screen.getByLabelText('Race');

    await user.click(trigger);

    const list = screen.getByRole('listbox', { name: 'Race' });
    expect(trigger).toHaveAttribute('aria-expanded', 'true');
    expect(trigger).toHaveAttribute('aria-haspopup', 'listbox');
    expect(trigger).toHaveAttribute('aria-controls', list.id);
    expect(trigger).toHaveAttribute(
      'aria-activedescendant',
      `character-race-option-${playableRaces[0].id}`,
    );

    const options = within(list).getAllByRole('option');
    expect(options.map((option) => option.id)).toEqual(
      playableRaces.map((item) => `character-race-option-${item.id}`),
    );
    expect(options.filter((option) => option.getAttribute('aria-selected') === 'true')).toHaveLength(1);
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
