import '@testing-library/jest-dom/vitest';
import { beforeEach } from 'vitest';

// The app autosaves to the browser's own storage. One test's build must never be the next test's
// starting sheet, so every test starts with an empty store.
beforeEach(() => {
  try {
    localStorage.clear();
  } catch {
    // A DOM without storage has nothing to clear.
  }
});
