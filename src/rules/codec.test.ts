// @vitest-environment jsdom
import { describe, expect, test } from 'vitest';
import { ATTR_KEYS, SKILL_KEYS } from '../data/types';
import { newBuild, newCharacter } from './build';
import type { Build, Character } from './build';
import { ATTRIBUTE_DEFAULTS, BASES } from './codec';
import { decodeBuild, encodeBuild, fromWire, toWire } from './codec';
import { availableAbilities, availablePhrases, availableTalents } from './picks';
import { picksAt } from './progression';
import { canRaiseSkill } from './skills';
import { DATA, makeCompanion } from '../data';

const CLASS_KEYS = ['barbarian', 'chanter', 'wizard', 'cipher', 'druid', 'priest'];

function classIdOf(key: string): number {
  return DATA.classes.find((klass) => klass.key === key)!.id;
}

/**
 * The plan's test helper: a character with every offer taken and skills raised in SKILL_KEYS
 * order as far as the points allow, level by level from 1 to 16.
 */
export function fullCharacter(classId: number, name: string): Character {
  const klass = DATA.classes.find((item) => item.id === classId)!;
  let character: Character = { ...newCharacter(name), classId };
  // A druid and a priest need a sub choice; take the first playable one.
  const sub = klass.sub?.options.find((option) => option.playable);
  if (sub) character = { ...character, subId: sub.id };

  for (let level = 1; level <= 16; level += 1) {
    const quota = picksAt(klass.key, level);
    const picked = {
      abilities: availableAbilities(character, level)
        .slice(0, quota.abilities)
        .map((ability) => ability.id),
      phrases: availablePhrases(character, level)
        .slice(0, quota.phrases)
        .map((ability) => ability.id),
      talents: availableTalents(character, level)
        .slice(0, quota.talents)
        .map((talent) => talent.id),
    };
    const levels = character.levels.map((entry, index) =>
      index === level - 1 ? { ...entry, ...picked } : entry,
    );
    character = { ...character, levels };
    for (const key of SKILL_KEYS) {
      while (canRaiseSkill(character, key, level)) {
        character = {
          ...character,
          levels: character.levels.map((entry, index) =>
            index === level - 1
              ? { ...entry, skills: { ...entry.skills, [key]: entry.skills[key] + 1 } }
              : entry,
          ),
        };
      }
    }
  }
  return character;
}

function partyBuild(): Build {
  const slots = CLASS_KEYS.map((key, index) => fullCharacter(classIdOf(key), `Member ${index + 1}`));
  return {
    mode: 'party',
    active: 2,
    slots: [...slots, null, null, null],
    notes: '',
  };
}

/** A version 1 link around a hand-built wire payload: base64url, no padding, as the codec writes it. */
async function payloadLink(payload: unknown): Promise<string> {
  // JSON with undefined everywhere is not a link at all, so the codec never sees a valid one.
  const text = JSON.stringify(payload);
  if (text === undefined) return 'not-a-link';
  const bytes = await encodePayload(new TextEncoder().encode(text));
  let binary = '';
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return '1.' + btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

/** deflate-raw, the same stream the codec uses, so a test payload survives compression. */
async function encodePayload(bytes: Uint8Array): Promise<Uint8Array> {
  const input = new ReadableStream<Uint8Array>({
    start(controller) {
      controller.enqueue(bytes);
      controller.close();
    },
  });
  return new Uint8Array(
    await new Response(
      input.pipeThrough(new CompressionStream('deflate-raw') as unknown as ReadableWritablePair<Uint8Array, Uint8Array>),
    ).arrayBuffer(),
  );
}

function validPayload(): unknown[] {
  return toWire(newBuild()) as unknown[];
}

describe('codec round trip', () => {
  test('round trip: decode(encode(b)).build equals b for a fresh build', async () => {
    const build = newBuild();
    const { build: back, removed } = await decodeBuild(await encodeBuild(build));
    expect(back).toEqual(build);
    expect(removed).toEqual([]);
  });

  test('round trip: decode(encode(b)).build equals b for a party of six full characters', async () => {
    const build = partyBuild();
    const { build: back, removed } = await decodeBuild(await encodeBuild(build));
    expect(back).toEqual(build);
    expect(removed).toEqual([]);
  });

  test('round trip keeps a tricky name and notes with emoji and newlines', async () => {
    const build = newBuild();
    const character = build.slots[0]!;
    build.slots[0] = { ...character, name: '?? "Ædyr" <script>' };
    build.notes = 'Line one\nLine two 🗡️';
    const { build: back } = await decodeBuild(await encodeBuild(build));
    expect(back.slots[0]!.name).toBe('?? "Ædyr" <script>');
    expect(back.notes).toBe('Line one\nLine two 🗡️');
  });

  test('N10: a party of six full characters with empty notes encodes to fewer than 2000 characters', async () => {
    const encoded = await encodeBuild(partyBuild());
    expect(encoded.length).toBeLessThan(2000);
  });
});

describe('codec rejects bad input', () => {
  const badFor = (text: string) => decodeBuild(text);

  test("'' throws 'bad link'", async () => {
    await expect(badFor('')).rejects.toThrow('bad link');
  });

  test("'1.' throws 'bad link'", async () => {
    await expect(badFor('1.')).rejects.toThrow('bad link');
  });

  test("'1.!!!!' throws 'bad link'", async () => {
    await expect(badFor('1.!!!!')).rejects.toThrow('bad link');
  });

  test("a truncated payload throws 'bad link'", async () => {
    const valid = await encodeBuild(newBuild());
    await expect(badFor(valid.slice(0, 20))).rejects.toThrow('bad link');
  });

  test("'abc' throws 'bad link'", async () => {
    await expect(badFor('abc')).rejects.toThrow('bad link');
  });

  test("a payload whose slot 0 is empty throws 'bad link'", async () => {
    const payload = validPayload();
    payload[3] = 0;
    await expect(badFor(await payloadLink(payload))).rejects.toThrow('bad link');
  });

  test("attrs containing 99 throw 'bad link'", async () => {
    const payload = validPayload();
    (payload[3] as unknown[])[7] = [99, 10, 10, 10, 10, 10];
    await expect(badFor(await payloadLink(payload))).rejects.toThrow('bad link');
  });

  test("'2.xxxx' throws 'newer version'", async () => {
    await expect(badFor('2.xxxx')).rejects.toThrow('newer version');
  });
});

describe('codec sanitizes', () => {
  test('an unknown ability id is dropped and reported while the rest loads', async () => {
    const payload = validPayload();
    const slot = payload[3] as unknown[];
    // Levels sit at slot index 8; a stray ability id goes on the barbarian's level 1 list.
    const levels = slot[8] as unknown[][];
    levels[0]![0] = [999999, ...(levels[0]![0] as number[])];
    const { build, removed } = await decodeBuild(await payloadLink(payload));

    expect(build.slots[0]!.levels[0]!.abilities).not.toContain(999999);
    expect(removed).toEqual([{ level: 1, type: 'ability', id: 999999, name: 'Unknown' }]);
    // The rest is untouched.
    expect(build.mode).toBe('single');
  });
});

describe('fromWire checks every value', () => {
  test('a non-array is bad', () => {
    expect(() => fromWire({})).toThrow('bad link');
  });

  test('a slot with a known companion id is read as that companion', () => {
    const payload = validPayload();
    (payload[3] as unknown[])[0] = 3;
    const build = fromWire(payload);
    expect(build.slots[0]!.kind).toBe('companion');
    expect(build.slots[0]!.companionId).toBe(3);
    expect(build.slots[0]!.name).toBe(makeCompanion(3).name);
  });

  test('an unknown class id is bad', () => {
    const payload = validPayload();
    (payload[3] as unknown[])[5] = 99999;
    expect(() => fromWire(payload)).toThrow('bad link');
  });

  test('a sub id that belongs to no option is bad', () => {
    const payload = validPayload();
    (payload[3] as unknown[])[6] = 99999;
    expect(() => fromWire(payload)).toThrow('bad link');
  });

  test('an active slot that is empty is bad', () => {
    const payload = validPayload();
    payload[1] = 2;
    expect(() => fromWire(payload)).toThrow('bad link');
  });

  test('the attribute defaults and bases the layout uses are the ones the helper reports', () => {
    expect(ATTRIBUTE_DEFAULTS).toEqual(Object.fromEntries(ATTR_KEYS.map((key) => [key, 10])));
    expect(BASES).toEqual({ attrs: 3, name: 32, notes: 500, levels: 16 });
  });
});

describe('party links', () => {
  function party(): Build {
    return {
      mode: 'party',
      active: 2,
      slots: [newCharacter('Watcher'), makeCompanion(1), makeCompanion(2), makeCompanion(3), null, null],
      notes: 'party notes',
    };
  }

  test('round trip of a party with three companions', async () => {
    const link = await encodeBuild(party());
    const loaded = (await decodeBuild(link)).build;
    expect(loaded.mode).toBe('party');
    expect(loaded.active).toBe(2);
    expect(loaded.notes).toBe('party notes');
    expect(loaded.slots.slice(0, 4).map((slot) => slot?.companionId ?? null)).toEqual([null, 1, 2, 3]);
    expect(loaded.slots[1]).toEqual(makeCompanion(1));
    expect(loaded.slots.slice(4)).toEqual([null, null]);
  });

  test('a companion slot with tampered attributes loads with the real attributes', async () => {
    const tampered: Character = {
      ...makeCompanion(2),
      name: 'Fake Eder',
      attrs: { mig: 18, con: 18, dex: 18, per: 18, int: 18, res: 18 },
    };
    const build: Build = {
      mode: 'party',
      active: 2,
      slots: [newCharacter('Watcher'), tampered, null, null, null, null],
      notes: '',
    };
    const loaded = (await decodeBuild(await encodeBuild(build))).build;
    const real = makeCompanion(2);
    expect(loaded.slots[1]!.attrs).toEqual(real.attrs);
    expect(loaded.slots[1]!.name).toBe(real.name);
    expect(loaded.slots[1]!.levels[0]).toEqual(real.levels[0]);
  });

  test("companion id 99 throws 'bad link'", async () => {
    const build: Build = {
      mode: 'party',
      active: 2,
      slots: [newCharacter('Watcher'), { ...makeCompanion(1), companionId: 99 }, null, null, null, null],
      notes: '',
    };
    await expect(decodeBuild(await encodeBuild(build))).rejects.toThrow('bad link');
  });

  test('an older link with active 0 opens as single mode on slot 1', async () => {
    const old: Build = { ...newBuild(), active: 0 };
    old.slots[0]!.name = 'Old Watcher';
    const loaded = (await decodeBuild(await encodeBuild(old))).build;
    expect(loaded.mode).toBe('single');
    expect(loaded.active).toBe(1);
    expect(loaded.slots[0]!.name).toBe('Old Watcher');
  });
});
