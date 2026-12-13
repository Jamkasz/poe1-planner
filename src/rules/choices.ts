import { newCharacter } from './build';
import type { Character } from './build';

/**
 * Whether the player has already chosen anything for this character. The Randomize dialog asks
 * only in that case: a fresh character has nothing to lose, so a question would be pure friction.
 * An untouched character is the one the reset gives back: the starting race, culture, background
 * and class, no pick at any level, no skill point spent and, for a custom character, no attribute
 * point spent. A companion's fixed level 1, identity and attributes are the game's, not choices.
 */
export function hasChoices(c: Character): boolean {
  const fresh = newCharacter(c.name);
  if (
    c.raceId !== fresh.raceId ||
    c.cultureId !== fresh.cultureId ||
    c.backgroundId !== fresh.backgroundId ||
    c.classId !== fresh.classId
  ) {
    return true;
  }
  const levels = c.kind === 'companion' ? c.levels.slice(1) : c.levels;
  if (levels.some((level) => level.abilities.length > 0 || level.phrases.length > 0 || level.talents.length > 0)) {
    return true;
  }
  if (levels.some((level) => Object.values(level.skills).some((rank) => rank > 0))) return true;
  return c.kind === 'custom' && JSON.stringify(c.attrs) !== JSON.stringify(fresh.attrs);
}
