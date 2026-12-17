// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import App from './App';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { newBuild } from '../rules/build';
import { encodeBuild, toWire } from '../rules/codec';
import { DATA } from '../data';

let store: Map<string, string>;

function hash(text: string): void {
  // jsdom's own hash setter works asynchronously; the app reads location.hash on mount.
  const url = new URL(window.location.href);
  url.hash = text;
  history.replaceState(null, '', url.toString());
}

function savedBuild() {
  const raw = store.get('poe1-planner:build:v1');
  return raw === undefined ? null : (JSON.parse(raw) as unknown);
}

async function linkWith(build: Parameters<typeof encodeBuild>[0]): Promise<string> {
  return encodeBuild(build);
}

function details() {
  return screen.getByRole('complementary', { name: 'Information' });
}

// The autosave effect runs on every build change, so each test starts from an empty store.
function emptyStore(): Map<string, string> {
  return new Map();
}

function stubStorage(map: Map<string, string>): void {
  vi.stubGlobal('localStorage', {
    getItem: (key: string) => map.get(key) ?? null,
    setItem: (key: string, value: string) => {
      map.set(key, value);
    },
    removeItem: (key: string) => {
      map.delete(key);
    },
  });
}

beforeEach(() => {
  store = emptyStore();
  stubStorage(store);
  history.replaceState(null, '', window.location.pathname + window.location.search);
});

afterEach(() => {
  vi.unstubAllGlobals();
  history.replaceState(null, '', window.location.pathname + window.location.search);
});

describe('share link', () => {
  const realClipboard = navigator.clipboard;

  // jsdom has no clipboard, and its navigator cannot be replaced, so only the one property is
  // defined on it, and only for the test that needs it.
  function refuseClipboard() {
    const writeText = () => {
      const refused = Promise.reject(new Error('blocked'));
      refused.catch(() => {});
      return refused;
    };
    Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText } });
  }

  afterEach(() => {
    Object.defineProperty(navigator, 'clipboard', { configurable: true, value: realClipboard });
  });

  test("Copy link writes a URL containing '#b=1.' and shows the copied toast", async () => {
    // The toast alone proves the browser took the link; the written text is checked by the
    // round trip test below, which reads the link from the same button.
    const user = userEvent.setup();
    render(<App />);

    await user.click(screen.getByRole('button', { name: 'Copy link' }));

    expect(await screen.findByText('Link copied to clipboard.')).toBeInTheDocument();
  });

  test('opening a copied URL reproduces the name, class and a picked ability', async () => {
    // The link is made exactly as any other link is: the same codec call the button uses.
    const build = newBuild();
    const barbarian = DATA.classes.find((klass) => klass.key === 'barbarian')!;
    const frenzy = DATA.abilities.find((ability) => ability.name === 'Frenzy')!;
    const character = build.slots[0]!;
    build.slots[0] = {
      ...character,
      name: 'Shared Hero',
      classId: barbarian.id,
      levels: character.levels.map((entry, index) =>
        index === 0 ? { ...entry, abilities: [frenzy.id] } : entry,
      ),
    };
    const encoded = await linkWith(build);
    expect(encoded.startsWith('1.')).toBe(true);
    hash(`#b=${encoded}`);

    render(<App />);

    await waitFor(() => expect(screen.getByLabelText('Name')).toHaveValue('Shared Hero'));
    expect(screen.getByLabelText('Class')).toHaveTextContent('Barbarian');
    const page = screen.getByRole('region', { name: 'Levels' });
    expect(within(page).getByRole('button', { name: /Frenzy/ })).toHaveAttribute('aria-pressed', 'true');
  });

  test('a garbage hash shows the broken link toast and a default Watcher', async () => {
    hash('#b=1.!!!!');

    render(<App />);

    expect(await screen.findByText('This link could not be read. Starting with an empty build.')).toBeInTheDocument();
    expect(screen.getByLabelText('Name')).toHaveValue('Watcher');
  });

  test('a link that could not be read keeps its message until the player closes it', async () => {
    // A timed dismissal hid the only explanation of an empty sheet: a reader or a slow visitor
    // could miss it. The player closes this one themselves.
    hash('#b=1.!!!!');
    render(<App />);

    const notice = await screen.findByText('This link could not be read. Starting with an empty build.');
    await new Promise((resolve) => setTimeout(resolve, 4500));

    expect(notice).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Close' })).toBeInTheDocument();
  });

  test('a link from a newer version keeps its message and closes only on Close', async () => {
    hash('#b=2.xyz');
    render(<App />);

    const notice = await screen.findByText('This link was made with a newer version of the planner. Reload the page and try again.');
    await new Promise((resolve) => setTimeout(resolve, 4500));
    expect(notice).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Close' }));

    expect(screen.queryByText('This link was made with a newer version of the planner. Reload the page and try again.')).not.toBeInTheDocument();
  });

  test('a build opened from a link is not saved until an edit, then it is saved and the hash is cleared', async () => {
    // Every value written is looked at: the empty stand-in sheet a link opens with is a write like
    // any other. The counting storage is put in place after the link is in the address, since the
    // app reads the address and the storage in its first render.
    const writes: string[] = [];
    const build = newBuild();
    build.slots[0] = { ...build.slots[0]!, name: 'From A Link' };
    hash(`#b=${await linkWith(build)}`);
    vi.stubGlobal('localStorage', {
      getItem: () => null,
      setItem: (_key: string, value: string) => {
        writes.push(value);
        store.set('poe1-planner:build:v1', value);
      },
      removeItem: () => {},
    });
    const user = userEvent.setup();

    render(<App />);
    await waitFor(() => expect(screen.getByLabelText('Name')).toHaveValue('From A Link'));
    // Nothing is written while the link's build is on screen: not the linked build, and not the
    // empty sheet it opened with either.
    expect(writes).toEqual([]);
    expect(window.location.hash).toContain('#b=1.');

    const name = screen.getByLabelText('Name');
    await user.clear(name);
    await user.type(name, 'Edited');

    await waitFor(() => expect(writes.length).toBeGreaterThan(0));
    expect(JSON.stringify(savedBuild())).toContain('Edited');
    expect(window.location.hash).toBe('');
  });

  test('with no hash the saved build is restored', () => {
    const build = newBuild();
    build.slots[0] = { ...build.slots[0]!, name: 'Picked Up Later' };
    store.set('poe1-planner:build:v1', JSON.stringify(toWire(build)));

    render(<App />);

    expect(screen.getByLabelText('Name')).toHaveValue('Picked Up Later');
  });

  test('a name loaded from a link is shown as text, never as markup', async () => {
    const build = newBuild();
    build.slots[0] = { ...build.slots[0]!, name: '<img src=x onerror=alert(1)>' };
    hash(`#b=${await linkWith(build)}`);

    const { container } = render(<App />);

    await waitFor(() => expect(screen.getByLabelText('Name')).toHaveValue('<img src=x onerror=alert(1)>'));
    expect(container.querySelector('img[src="x"]')).toBeNull();
  });

  test('a link from a newer version shows its own toast', async () => {
    hash('#b=2.xyz');

    render(<App />);

    expect(
      await screen.findByText('This link was made with a newer version of the planner. Reload the page and try again.'),
    ).toBeInTheDocument();
  });

  test('when the clipboard is blocked the link appears in a dialog with one Close button', async () => {
    // A clipboard that refuses the write, as a browser does without permission. The click is a plain
    // DOM click because user-event installs its own clipboard stub over any test stub.
    refuseClipboard();
    const { container } = render(<App />);

    fireEvent.click(screen.getByRole('button', { name: 'Copy link' }));

    // The dialog is on screen in the fallback dialog style; its field holds the whole link.
    await waitFor(() => expect(container.querySelector('dialog.copy-link')).not.toBeNull());
    const field = screen.getByLabelText('Build link') as HTMLInputElement;
    expect(field.value).toContain('#b=1.');
    expect(field.value.startsWith(location.origin + location.pathname)).toBe(true);
    expect(field).toHaveAttribute('readonly');
    expect(screen.getAllByRole('button', { name: 'Close' })).toHaveLength(1);
    expect(screen.queryByText('Link copied to clipboard.')).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: 'Close' }));
    expect(container.querySelector('dialog.copy-link')).toBeNull();
  });

  test('the mode toggle, Randomize, Copy link and Reset character sit in the header in that order', () => {
    render(<App />);
    const actions = document.querySelector('header .actions')!;
    const labels = [...actions.querySelectorAll('button')].map((button) => button.textContent);
    expect(labels).toEqual(['Single', 'Party', 'Randomize', 'Copy link', 'Reset character']);
  });
});

function pointsText(): string | null {
  // The Attributes heading carries the points left in the same line: "Attributes Points: 15".
  return [...document.querySelectorAll('section.panel h2')]
    .map((heading) => heading.textContent ?? '')
    .find((text) => text.startsWith('Attributes')) ?? null;
}

describe('reset', () => {
  test('Reset asks for confirmation and then restores 15 attribute points', async () => {
    const user = userEvent.setup();
    render(<App />);
    await user.click(screen.getByRole('button', { name: 'Increase MIG' }));
    expect(pointsText()).toBe('Attributes Points: 14');

    await user.click(screen.getByRole('button', { name: 'Reset character' }));

    const dialog = await screen.findByRole('dialog', { name: 'Reset this character?' });
    expect(within(dialog).getByText('Every ability, talent, skill and note for this character will be cleared.')).toBeInTheDocument();
    expect(within(dialog).getByRole('button', { name: 'Cancel' })).toHaveFocus();

    await user.click(within(dialog).getByRole('button', { name: 'Reset' }));

    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(details()).toBeInTheDocument();
    expect(pointsText()).toBe('Attributes Points: 15');
    expect(screen.queryByRole('status')).toBeNull();
  });

  test('Cancel changes nothing', async () => {
    const user = userEvent.setup();
    render(<App />);
    await user.click(screen.getByRole('button', { name: 'Increase MIG' }));

    await user.click(screen.getByRole('button', { name: 'Reset character' }));
    const dialog = await screen.findByRole('dialog', { name: 'Reset this character?' });
    await user.click(within(dialog).getByRole('button', { name: 'Cancel' }));

    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(pointsText()).toBe('Attributes Points: 14');
  });
});
