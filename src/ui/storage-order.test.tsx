// @vitest-environment jsdom
import { describe, expect, test, vi } from 'vitest';
import { StrictMode } from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import App from './App';
import { newBuild } from '../rules/build';
import { encodeBuild, toWire } from '../rules/codec';

// The Owner's report: a saved or shared build was on screen, and a reload brought back the empty
// sheet. These tests run the app in StrictMode, as the real page mounts it, and change the build
// the way the page itself does: through its controls.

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
  history.replaceState(null, '', window.location.pathname + window.location.search);
});

afterEach(() => {
  vi.unstubAllGlobals();
  history.replaceState(null, '', window.location.pathname + window.location.search);
  document.body.replaceChildren();
});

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
    store.set('poe1-planner:build:v1', written);

    render(
      <StrictMode>
        <App />
      </StrictMode>,
    );

    // Read before any effect gets the chance to save the empty sheet over it.
    expect(screen.getByLabelText('Name')).toHaveValue('Owner Test');
    expect(store.get('poe1-planner:build:v1')).toBe(written);
  });

  test('typing a name saves the build, and the next load brings the same name back', async () => {
    const first = render(
      <StrictMode>
        <App />
      </StrictMode>,
    );
    fireEvent.change(screen.getByLabelText('Name'), { target: { value: 'Owner Test' } });
    expect(screen.getByLabelText('Name')).toHaveValue('Owner Test');
    // The autosave writes in an effect, which Testing Library runs before it returns.
    await waitFor(() => expect(JSON.stringify(savedWire())).toContain('Owner Test'));
    first.unmount();

    render(
      <StrictMode>
        <App />
      </StrictMode>,
    );
    expect(screen.getByLabelText('Name')).toHaveValue('Owner Test');
  });

  test('a change of class is saved, and the next load keeps that class', () => {
    const first = render(
      <StrictMode>
        <App />
      </StrictMode>,
    );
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

    render(
      <StrictMode>
        <App />
      </StrictMode>,
    );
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

    render(
      <StrictMode>
        <App />
      </StrictMode>,
    );

    await waitFor(() => expect(screen.getByLabelText('Name')).toHaveValue('Linked'));
    // A build from a link is never written on load; only its first edit saves it.
    const loadWrite = store.get('poe1-planner:build:v1');
    expect(loadWrite === undefined || !loadWrite.includes('Linked')).toBe(true);
    expect(window.location.hash).toContain('#b=1.');

    fireEvent.click(screen.getByRole('button', { name: 'Increase MIG' }));
    expect(JSON.stringify(savedWire())).toContain('[11,10,10,10,10,12]');
    expect(window.location.hash).toBe('');
  });
});
