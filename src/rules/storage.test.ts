// @vitest-environment jsdom
import { afterEach, describe, expect, test, vi } from 'vitest';
import { makeCompanion } from '../data';
import { newBuild } from './build';
import { loadSavedBuild, saveBuild } from './storage';

function stubStorage(store: Map<string, string>) {
  vi.stubGlobal('localStorage', {
    getItem: (key: string) => store.get(key) ?? null,
    setItem: (key: string, value: string) => {
      store.set(key, value);
    },
    removeItem: (key: string) => {
      store.delete(key);
    },
  });
  return store;
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('storage', () => {
  test('save then load returns an equal build', () => {
    stubStorage(new Map());
    const build = newBuild();
    build.slots[0]!.name = 'Saved Watcher';
    saveBuild(build);
    expect(loadSavedBuild()).toEqual(build);
  });

  test('load returns null when getItem throws', () => {
    vi.stubGlobal('localStorage', {
      getItem: () => {
        throw new Error('blocked');
      },
      setItem: () => {},
    });
    expect(loadSavedBuild()).toBeNull();
  });

  test('save does not throw when setItem throws', () => {
    vi.stubGlobal('localStorage', {
      getItem: () => null,
      setItem: () => {
        throw new Error('quota');
      },
    });
    expect(() => saveBuild(newBuild())).not.toThrow();
  });

  test('load returns null for garbage JSON', () => {
    const store = stubStorage(new Map());
    store.set('poe1-planner:build:v1', '{not json');
    expect(loadSavedBuild()).toBeNull();
  });

  test('load returns null for a build shape the codec rejects', () => {
    const store = stubStorage(new Map());
    store.set('poe1-planner:build:v1', JSON.stringify([9, 9]));
    expect(loadSavedBuild()).toBeNull();
  });

  test('autosave keeps party mode and companions', () => {
    stubStorage(new Map());
    const build = newBuild();
    build.mode = 'party';
    build.active = 2;
    build.slots[1] = makeCompanion(2);
    saveBuild(build);
    expect(loadSavedBuild()).toEqual(build);
  });
});
