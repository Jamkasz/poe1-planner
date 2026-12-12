import type { Removal } from '../rules/build';

export function removedMessage(removed: Removal[]): string | null {
  if (removed.length === 0) return null;
  const shown = removed.slice(0, 5).map((item) => `Level ${item.level} ${item.name}`);
  const extra = removed.length - shown.length;
  return `Removed: ${shown.join(', ')}${extra > 0 ? ` and ${extra} more` : ''}`;
}
