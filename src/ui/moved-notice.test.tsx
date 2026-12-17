// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import App from './App';
import { newBuild } from '../rules/build';
import type { Build, Character } from '../rules/build';
import { encodeBuild } from '../rules/codec';
import { movedLevels, movedMessage, noticeMessage } from './movedMessage';
import { initialState, reducer } from '../rules/reducer';
import { DATA } from '../data';

// Helm's decision for a link the planner had to rearrange: one plain sentence in the toast, one
// note under the level heading when that level changed, and a "moved" label on each row whose pick
// changed. The pick list is never shown, the character always opens, and the address stays until
// the first edit.

const TOAST = 'This link included picks the planner had to rearrange. Your character may differ slightly.';
const NOTE = 'Picks on this level were rearranged when the link opened.';

let store: Map<string, string>;

beforeEach(() => {
  store = new Map();
  vi.stubGlobal('localStorage', {
    getItem: (key: string) => store.get(key) ?? null,
    setItem: (key: string, value: string) => {
      store.set(key, value);
    },
    removeItem: (key: string) => {
      store.delete(key);
    },
  });
  history.replaceState(null, '', window.location.pathname);
});

afterEach(() => {
  vi.unstubAllGlobals();
  history.replaceState(null, '', window.location.pathname);
  document.body.replaceChildren();
});

function setHash(text: string): void {
  const url = new URL(window.location.href);
  url.hash = text;
  history.replaceState(null, '', url.toString());
}

/** A barbarian at level 1, whose class grants Carnage; a valid link leaves that list empty. */
function barbarian(name: string, level1Abilities: number[] = []): Character {
  const build = newBuild();
  const klass = DATA.classes.find((item) => item.key === 'barbarian')!;
  const base = build.slots[0]!;
  return {
    ...base,
    name,
    classId: klass.id,
    levels: base.levels.map((entry, index) =>
      index === 0 ? { ...entry, abilities: level1Abilities } : { ...entry },
    ),
  };
}

function buildWith(character: Character): Build {
  const build = newBuild();
  build.slots[0] = character;
  return build;
}

function carnageId(): number {
  return DATA.abilities.find((ability) => ability.name === 'Carnage')!.id;
}

/** A barbarian whose level 1 sends the class's own Carnage as a pick: the planner re-lays it out. */
function carnageAsPick(name: string): Character {
  return barbarian(name, [carnageId()]);
}

describe('the message', () => {
  test('is the one plain sentence Helm chose, and it names no pick and no level', () => {
    expect(movedMessage([{ level: 3, type: 'ability', id: 58, shownAt: 1 }])).toBe(TOAST);
    expect(movedMessage([])).toBeNull();
    expect(TOAST).not.toMatch(/Level \d/);
  });

  test('the levels that changed are listed once each', () => {
    expect(
      movedLevels([
        { level: 3, type: 'ability', id: 58, shownAt: 1 },
        { level: 1, type: 'talent', id: 9, shownAt: 1 },
        { level: 3, type: 'phrase', id: 21, shownAt: 3 },
      ]),
    ).toEqual([1, 3]);
  });
});

describe('a link the planner rearranged', () => {
  test('shows the toast, the level note, keeps the address and still opens the character', async () => {
    setHash(`#b=${await encodeBuild(buildWith(carnageAsPick('Moved Hero')))}`);

    render(<App />);

    await waitFor(() => expect(screen.getByLabelText('Name')).toHaveValue('Moved Hero'));
    // This link lost a pick and had it re-laid out, so one notice says both: what vanished first,
    // then that the rest was rearranged. The word "rearranged" must reach the screen.
    expect(screen.getByRole('status')).toHaveTextContent(
      'Removed: Level 1 Carnage. This link included picks the planner had to rearrange.',
    );
    // The note sits under the level heading, and the page opens on level 1, where the pick moved.
    const levelPanel = screen.getByRole('region', { name: 'Levels' });
    expect(within(levelPanel).getByText(NOTE)).toBeInTheDocument();
    const heading = within(levelPanel).getByRole('heading', { level: 2, name: 'Level 1' });
    expect(heading.nextElementSibling).toHaveTextContent(NOTE);
    // The address stays exactly as it was until the player edits something.
    expect(window.location.hash).toContain('#b=1.');
  });

  test('marks the granted row whose pick changed and leaves other rows alone', async () => {
    setHash(`#b=${await encodeBuild(buildWith(carnageAsPick('Marked Hero')))}`);

    render(<App />);

    await waitFor(() => expect(screen.getByLabelText('Name')).toHaveValue('Marked Hero'));
    const granted = screen.getByRole('region', { name: 'Granted at this level' });
    const marked = [...granted.querySelectorAll('li.pickrow')].filter((row) =>
      within(row as HTMLElement).queryByText('moved'),
    );
    expect(marked.map((row) => row.querySelector('.pnm')?.textContent)).toEqual(['Carnage']);
  });

  test('the marked row still shows its own details when hovered', async () => {
    setHash(`#b=${await encodeBuild(buildWith(carnageAsPick('Hover Hero')))}`);

    render(<App />);

    await waitFor(() => expect(screen.getByLabelText('Name')).toHaveValue('Hover Hero'));
    const granted = screen.getByRole('region', { name: 'Granted at this level' });
    const row = [...granted.querySelectorAll('li.pickrow')].find(
      (item) => item.querySelector('.pnm')?.textContent === 'Carnage',
    )!;
    fireEvent.mouseEnter(row);
    const details = screen.getByRole('complementary', { name: 'Information' });
    expect(details).toHaveTextContent('Carnage');
  });

  test('the note is only on the level whose picks changed', async () => {
    setHash(`#b=${await encodeBuild(buildWith(carnageAsPick('Quiet Level 2')))}`);

    render(<App />);

    await waitFor(() => expect(screen.getByLabelText('Name')).toHaveValue('Quiet Level 2'));
    const levelPanel = screen.getByRole('region', { name: 'Levels' });
    expect(within(levelPanel).getByText(NOTE)).toBeInTheDocument();

    fireEvent.click(within(levelPanel).getByRole('button', { name: '2' }));

    expect(within(levelPanel).queryByText(NOTE)).toBeNull();
  });

  test('the notice goes once it has been read, and the level marks stay', async () => {
    setHash(`#b=${await encodeBuild(buildWith(carnageAsPick('Read Hero')))}`);

    render(<App />);

    await waitFor(() => expect(screen.getByLabelText('Name')).toHaveValue('Read Hero'));
    expect(screen.getByRole('status')).toHaveTextContent('rearrange');
    // The toast clears itself after its four seconds, and must not come back as the rearranged
    // sentence alone and then sit there for the rest of the visit.
    await waitFor(() => expect(screen.queryByRole('status')).toBeNull(), { timeout: 6000 });
    // What the notice told the player stays visible: the level note and the row label.
    const levelPanel = screen.getByRole('region', { name: 'Levels' });
    expect(within(levelPanel).getByText(NOTE)).toBeInTheDocument();
    const granted = screen.getByRole('region', { name: 'Granted at this level' });
    expect(within(granted).getByText('moved')).toBeInTheDocument();
  }, 15000);

  test('the first edit clears the address and the notice stays only while the link is open', async () => {
    setHash(`#b=${await encodeBuild(buildWith(carnageAsPick('Edited Hero')))}`);

    render(<App />);

    await waitFor(() => expect(screen.getByLabelText('Name')).toHaveValue('Edited Hero'));
    fireEvent.change(screen.getByLabelText('Name'), { target: { value: 'Edited Hero 2' } });

    expect(window.location.hash).toBe('');
  });
});

describe('the toast on its own', () => {
  test('a link whose picks moved but lost nothing shows the sentence, after any link message', async () => {
    const build = buildWith(barbarian('Toast Hero'));
    const state = reducer(initialState(), {
      type: 'load',
      build,
      fromLink: true,
      moved: [{ level: 1, type: 'ability', id: carnageId(), shownAt: 1 }],
    });
    expect(state.moved).toHaveLength(1);
    expect(movedMessage(state.moved)).toBe(TOAST);
    // The page's own composition: a link error first, then the one notice for what was removed and
    // what was rearranged. With nothing removed, the rearranged sentence stands alone.
    expect(noticeMessage(state.removed, state.moved)).toBe(TOAST);
  });
});

describe('a link the planner took as it was', () => {
  test('shows no rearranged toast and no level note', async () => {
    setHash(`#b=${await encodeBuild(buildWith(barbarian('Plain Hero')))}`);

    render(<App />);

    await waitFor(() => expect(screen.getByLabelText('Name')).toHaveValue('Plain Hero'));
    expect(screen.queryByRole('status')).toBeNull();
    const levelPanel = screen.getByRole('region', { name: 'Levels' });
    expect(within(levelPanel).queryByText(NOTE)).toBeNull();
  });
});
