import { fromWire, toWire } from './codec';
import type { Build } from './build';

const KEY = 'poe1-planner:build:v1';

/** Autosave: one entry in the visitor's own browser storage, and no error ever escapes. */
export function saveBuild(b: Build): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(toWire(b)));
  } catch {
    // Private windows, full storage and blocked storage all land here; the planner still runs.
  }
}

/** The last autosaved build, or null when there is none or it cannot be read. */
export function loadSavedBuild(): Build | null {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw === null) return null;
    return fromWire(JSON.parse(raw));
  } catch {
    return null;
  }
}
