// @vitest-environment jsdom
import { describe, expect, test } from 'vitest';
import { newBuild } from './build';
import type { Build, Character } from './build';
import { decodeBuild, encodeBuild } from './codec';
import { reduceReload } from './picks';
import { DATA } from '../data';

// The rule behind the rearranged notice, tested away from the page: which rows changed when a
// link's picks had to be re-laid out. A pick the rules remove for good is not "moved": it keeps
// the existing removed notice.

function buildWith(character: Character): Build {
  const build = newBuild();
  build.slots[0] = character;
  return build;
}

/** A barbarian at level 1: Carnage is granted by the class, never sent as a pick in a valid link. */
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

function carnageId(): number {
  return DATA.abilities.find((ability) => ability.name === 'Carnage')!.id;
}

async function opened(build: Build) {
  const decoded = await decodeBuild(await encodeBuild(build));
  return reduceReload(decoded.sent, decoded.build);
}

describe('reduceReload', () => {
  test('a class grant sent as a pick is a moved ability, with its level and the row that shows it', async () => {
    expect(await opened(buildWith(barbarian('Moved', [carnageId()])))).toEqual([
      { level: 1, type: 'ability', id: carnageId(), shownAt: 1 },
    ]);
  });

  test('a link that breaks no rule moves nothing', async () => {
    expect(await opened(buildWith(barbarian('Plain')))).toEqual([]);
  });

  test('a pick the rules remove for good is not counted as moved', async () => {
    const sent = barbarian('Lost');
    sent.classId = DATA.classes.find((item) => item.key === 'rogue')!.id;
    sent.levels[0] = { ...sent.levels[0]!, abilities: [7] };

    expect(await opened(buildWith(sent))).toEqual([]);
  });

  test('every moved pick names the level it was sent on', async () => {
    const sent = barbarian('Level Three');
    sent.levels[2] = { ...sent.levels[2]!, abilities: [carnageId()] };

    expect(await opened(buildWith(sent))).toEqual([{ level: 3, type: 'ability', id: carnageId(), shownAt: 1 }]);
  });
});
