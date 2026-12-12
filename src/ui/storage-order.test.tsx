// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { StrictMode } from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import App from './App';
import { newBuild } from '../rules/build';
import { encodeBuild, toWire } from '../rules/codec';

// The Owner's report: a saved or shared build was on screen, and a reload brought back the empty
// sheet. These tests run the app in StrictMode, as the real page mounts it, and change the build
// the way the page itself does: through its controls.
//
// Every value written to the storage is counted. The app reads storage during its first render, so
// the counting storage is in place before the app mounts: a test seeds the store, opens the app
// through a call it makes once its own storage is on, and no earlier piece of code can mount it.

let store: Map<string, string>;
/** Every value written to the storage, oldest first. */
let writes: string[];
/** Runs the test's own setup call, once, after the counting storage is in place. */
let pending: (() => void) | null;

beforeEach(() => {
  store = new Map();
  writes = [];
  pending = null;
  history.replaceState(null, '', window.location.pathname + window.location.search);
  // Installed here, but nothing is recorded until a test arms it, which keeps a render that a
  // previous test left behind out of this test's count.
  vi.stubGlobal('localStorage', {
    getItem: (key: string) => store.get(key) ?? null,
    setItem: (key: string, value: string) => {
      if (armed) {
        writes.push(value);
        store.set(key, value);
      }
    },
    removeItem: (key: string) => {
      store.delete(key);
    },
  });
});

let armed = false;

afterEach(() => {
  armed = false;
  vi.unstubAllGlobals();
  history.replaceState(null, '', window.location.pathname + window.location.search);
  document.body.replaceChildren();
});

/** Counts writes from this point on, and runs the test's setup call if it has one. */
function openApp() {
  armed = true;
  const setup = pending;
  pending = null;
  setup?.();
  return render(
    <StrictMode>
      <App />
    </StrictMode>,
  );
}

function savedWire(): unknown[] | null {
  const raw = store.get('poe1-planner:build:v1');
  return raw === undefined ? null : (JSON.parse(raw) as unknown[]);
}

/** The stored wire layout; a missing entry is a failure of the test itself. */
function storedWire(): unknown[] {
  const wire = savedWire();
  if (wire === null) throw new Error('nothing is saved');
  return wire;
}

function namedBuild(name: string) {
  const build = newBuild();
  build.slots[0] = { ...build.slots[0]!, name };
  return build;
}

function setHash(text: string): void {
  // jsdom keeps its own copy of the address in step with a same-page history call, and the app
  // reads that copy during its first render, as the browser would leave a pasted link.
  history.replaceState(null, '', text);
}

describe('a build in the browser storage survives the first render', () => {
  test('the first paint already holds the saved build, and the store is left as it was', () => {
    const written = JSON.stringify(toWire(namedBuild('Owner Test')));
    pending = () => store.set('poe1-planner:build:v1', written);

    openApp();

    // Read before any effect gets the chance to save the empty sheet over it.
    expect(screen.getByLabelText('Name')).toHaveValue('Owner Test');
    expect(store.get('poe1-planner:build:v1')).toBe(written);
  });

  test('typing a name saves the build, and the next load brings the same name back', async () => {
    const first = openApp();
    fireEvent.change(screen.getByLabelText('Name'), { target: { value: 'Owner Test' } });
    expect(screen.getByLabelText('Name')).toHaveValue('Owner Test');
    // The autosave writes in an effect, which Testing Library runs before it returns.
    await waitFor(() => expect(JSON.stringify(savedWire())).toContain('Owner Test'));
    first.unmount();

    openApp();
    expect(screen.getByLabelText('Name')).toHaveValue('Owner Test');
  });

  test('a change of class is saved, and the next load keeps that class', () => {
    const first = openApp();
    // The boxes for race, culture, background and class: only the class one starts on Barbarian.
    const classBox = screen
      .getAllByRole('combobox')
      .find((box) => box.textContent?.trim() === 'Barbarian')!;
    fireEvent.click(classBox);
    const option = screen
      .getAllByRole('option')
      .find((item) => (item.textContent ?? '').trim().startsWith('Chanter'))!;
    fireEvent.click(option);
    expect(classBox).toHaveTextContent('Chanter');
    // The wire layout puts the class at index 5 of the slot.
    const wire = storedWire();
    const slot = (wire as unknown[])[3] as unknown[];
    expect(slot[5]).toBe(2);
    first.unmount();

    openApp();
    const classBoxAgain = screen
      .getAllByRole('combobox')
      .find((box) => box.textContent?.trim() === 'Chanter')!;
    expect(classBoxAgain).toHaveTextContent('Chanter');
  });
});

describe('a build opened from a link survives the first render', () => {
  test('the link is decoded on the first load, and its first edit is saved without the address', async () => {
    const build = namedBuild('Linked');
    build.slots[0] = { ...build.slots[0]!, attrs: { ...build.slots[0]!.attrs, res: 12 } };
    setHash(`#b=${await encodeBuild(build)}`);

    openApp();

    await waitFor(() => expect(screen.getByLabelText('Name')).toHaveValue('Linked'));
    // A build from a link is never written on load; only its first edit saves it.
    expect(writes).toEqual([]);
    expect(window.location.hash).toContain('#b=1.');

    fireEvent.click(screen.getByRole('button', { name: 'Increase MIG' }));
    expect(JSON.stringify(savedWire())).toContain('[11,10,10,10,10,12]');
    expect(window.location.hash).toBe('');
  });

  test('a saved build opens a link and is still in the store after the link lands', async () => {
    const storedWireText = JSON.stringify(toWire(namedBuild('Stored')));
    pending = () => store.set('poe1-planner:build:v1', storedWireText);
    setHash(`#b=${await encodeBuild(namedBuild('Linked'))}`);

    openApp();

    await waitFor(() => expect(screen.getByLabelText('Name')).toHaveValue('Linked'));
    // The link may be opened by accident; the player's own saved build is untouched until they edit.
    // Nothing at all is written, so the blank stand-in sheet cannot land in the store either.
    expect(writes).toEqual([]);
    expect(store.get('poe1-planner:build:v1')).toBe(storedWireText);

    fireEvent.change(screen.getByLabelText('Name'), { target: { value: 'Linked, Edited' } });
    await waitFor(() => expect(JSON.stringify(savedWire())).toContain('Linked, Edited'));
    expect(window.location.hash).toBe('');
  });
});
