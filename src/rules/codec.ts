import { DATA, makeCompanion } from '../data';
import { ATTR_KEYS, SKILL_KEYS } from '../data/types';
import type { AttrKey, ClassDef, SkillKey } from '../data/types';
import { MAX_LEVEL, emptyLevel } from './build';
import type { Build, Character, LevelPlan, Removal } from './build';
import { BODY_SLOTS, MAX_SETS, emptyGear } from './gear';
import type { Gear } from './gear';
import { sanitize } from './picks';

/** The values the wire layout relies on, spelled once for the validator and the tests. */
export const ATTRIBUTE_DEFAULTS: Record<AttrKey, number> = {
  mig: 10,
  con: 10,
  dex: 10,
  per: 10,
  int: 10,
  res: 10,
};

export const BASES = { attrs: 3, name: 32, notes: 500, levels: MAX_LEVEL };

const VERSION = 1;
const SLOTS = 6;
const MIN_ATTR = 3;
const MAX_ATTR = 18;
// One level can put at most its skill points into one skill; six points a level is the ceiling.
const MAX_RANKS_PER_LEVEL = MAX_LEVEL * 6;

/** Any problem with a link's contents reads the same way to the player. */
function bad(): Error {
  return new Error('bad link');
}

/** Plain arrays only, no keys: build, then each slot, then each level. */
export function toWire(b: Build): unknown {
  const slots: unknown[] = [];
  for (const slot of b.slots) slots.push(slotToWire(slot));
  return [b.mode === 'party' ? 1 : 0, b.active, b.notes, ...slots];
}

function slotToWire(slot: Character | null): unknown {
  if (!slot) return 0;
  const levels: unknown[] = [];
  for (const entry of slot.levels) {
    const skills: unknown[] = [];
    for (const key of SKILL_KEYS) skills.push(entry.skills[key]);
    levels.push([entry.abilities, entry.phrases, entry.talents, skills]);
  }
  const attrs: unknown[] = [];
  for (const key of ATTR_KEYS) attrs.push(slot.attrs[key]);
  return [
    slot.companionId ?? 0,
    slot.name,
    slot.raceId,
    slot.cultureId,
    slot.backgroundId,
    slot.classId,
    slot.subId ?? 0,
    attrs,
    levels,
    gearToWire(slot.gear),
  ];
}

/** Worn gear, then each weapon set: [head, neck, armor, hands, ring1, ring2, feet, waist, m1, o1, ...]. */
function gearToWire(gear: Gear): unknown[] {
  const out: unknown[] = [];
  for (const slot of BODY_SLOTS) out.push(gear.body[slot] ?? 0);
  for (let index = 0; index < MAX_SETS; index += 1) {
    const set = gear.sets[index];
    out.push(set?.main ?? 0, set?.off ?? 0);
  }
  return out;
}

const GEAR_SLOTS = BODY_SLOTS.length;
const GEAR_LENGTH = GEAR_SLOTS + MAX_SETS * 2;

/** Gear from the extra element; a link written before this slice simply has no gear. */
function gearFromWire(value: unknown): Gear {
  if (value === undefined) return emptyGear();
  if (!Array.isArray(value) || value.length !== GEAR_LENGTH) throw bad();
  const ids = value.map((id) => asInt(id, 0, Number.MAX_SAFE_INTEGER));
  const gear = emptyGear();
  BODY_SLOTS.forEach((slot, index) => {
    const id = ids[index] ?? 0;
    gear.body[slot] = id === 0 ? null : id;
  });
  for (let index = 0; index < MAX_SETS; index += 1) {
    const main = ids[GEAR_SLOTS + index * 2] ?? 0;
    const off = ids[GEAR_SLOTS + index * 2 + 1] ?? 0;
    const set = gear.sets[index];
    if (set) {
      set.main = main === 0 ? null : main;
      set.off = off === 0 ? null : off;
    }
  }
  return gear;
}

function isInt(value: unknown, min: number, max: number): value is number {
  return typeof value === 'number' && Number.isInteger(value) && value >= min && value <= max;
}

function isRanksList(value: unknown): value is number[] {
  return Array.isArray(value) && value.every((rank) => isInt(rank, 0, MAX_RANKS_PER_LEVEL));
}

function isIdList(value: unknown): value is number[] {
  return Array.isArray(value) && value.every((id) => isInt(id, 1, Number.MAX_SAFE_INTEGER));
}

function classById(id: number): ClassDef | undefined {
  return DATA.classes.find((klass) => klass.id === id);
}

function isKnownSub(classId: number, subId: number): boolean {
  const klass = classById(classId);
  if (!klass) return false;
  if (klass.sub === undefined || klass.sub === null) return subId === 0;
  return klass.sub.options.some((option) => option.id === subId);
}

/** Tells TypeScript a value has passed the integer check, so a validated field needs no cast. */
function asInt(value: unknown, min: number, max: number): number {
  if (!isInt(value, min, max)) throw bad();
  return value;
}

/** Reads one slot, throwing 'bad link' on any problem so a half-read build is never returned. */
function slotFromWire(value: unknown): Character | null {
  if (value === 0) return null;
  if (!Array.isArray(value) || value.length < 9 || value.length > 10) throw bad();
  const companionId = asInt(value[0], 0, Number.MAX_SAFE_INTEGER);
  const name: unknown = value[1];
  const raceId = asInt(value[2], 1, Number.MAX_SAFE_INTEGER);
  const cultureId = asInt(value[3], 1, Number.MAX_SAFE_INTEGER);
  const backgroundId = asInt(value[4], 1, Number.MAX_SAFE_INTEGER);
  const classId = asInt(value[5], 1, Number.MAX_SAFE_INTEGER);
  const subId = asInt(value[6], 0, Number.MAX_SAFE_INTEGER);
  const attrs: unknown = value[7];
  const levels: unknown = value[8];
  const gear = gearFromWire(value[9]);
  if (!Array.isArray(levels) || levels.length !== MAX_LEVEL) throw bad();

  const levelPlans: LevelPlan[] = levels.map((entry: unknown) => {
    if (!Array.isArray(entry) || entry.length !== 4) throw bad();
    const abilities = entry[0];
    const phrases = entry[1];
    const talents = entry[2];
    const skills = entry[3];
    if (!isIdList(abilities) || !isIdList(phrases) || !isIdList(talents)) throw bad();
    if (!Array.isArray(skills) || skills.length !== SKILL_KEYS.length || !isRanksList(skills)) throw bad();
    const plan = emptyLevel();
    plan.abilities = [...(abilities as number[])];
    plan.phrases = [...(phrases as number[])];
    plan.talents = [...(talents as number[])];
    SKILL_KEYS.forEach((key: SkillKey, index: number) => {
      plan.skills[key] = (skills as number[])[index]!;
    });
    return plan;
  });

  if (companionId !== 0) {
    const companion = DATA.companions.find((item) => item.id === companionId);
    if (!companion) throw bad();
    // Identity, attributes and level 1 are the data file's; the link keeps only levels 2 to 16.
    const made = makeCompanion(companionId);
    return { ...made, levels: [made.levels[0]!, ...levelPlans.slice(1)], gear };
  }

  if (typeof name !== 'string') throw bad();
  if (!DATA.races.some((race) => race.id === raceId)) throw bad();
  if (!DATA.cultures.some((culture) => culture.id === cultureId)) throw bad();
  if (!DATA.backgrounds.some((bg) => bg.id === backgroundId)) throw bad();
  if (!classById(classId)) throw bad();
  if (!isKnownSub(classId, subId)) throw bad();
  if (!Array.isArray(attrs) || attrs.length !== ATTR_KEYS.length) throw bad();
  for (const attr of attrs) {
    if (!isInt(attr, MIN_ATTR, MAX_ATTR)) throw bad();
  }

  const attrRecord = {} as Record<AttrKey, number>;
  ATTR_KEYS.forEach((key: AttrKey, index: number) => {
    attrRecord[key] = (attrs as number[])[index]!;
  });

  const character: Character = {
    kind: 'custom',
    companionId: null,
    name,
    raceId,
    cultureId,
    backgroundId,
    classId,
    subId: subId === 0 ? null : subId,
    attrs: attrRecord,
    levels: levelPlans,
    gear,
  };
  return character;
}
/** The inverse of `toWire`, strict about everything and never lenient about a shape it does not know. */
export function fromWire(w: unknown): Build {
  if (!Array.isArray(w)) throw bad();
  // Indexing, not destructuring, so a missing part arrives as undefined and is refused.
  const modeFlag: unknown = w[0];
  // Older links always carried 0, when a build had one character; slots are 1-based now.
  const slotNumber = asInt(w[1], 0, SLOTS);
  const active = slotNumber === 0 ? 1 : slotNumber;
  const notes: unknown = w[2];
  if (modeFlag !== 0 && modeFlag !== 1) throw bad();
  if (typeof notes !== 'string') throw bad();

  const rest = w.slice(3);
  // A link with no character in it is not a build, even though every slot would be empty on its own.
  if (!rest.some((slot) => slot !== 0)) throw bad();
  const slots = rest.map((slot) => slotFromWire(slot));
  if (!slots[active - 1]) throw bad();

  const build: Build = {
    mode: modeFlag === 1 ? 'party' : 'single',
    active,
    slots,
    notes,
  };

  // The background always belongs to the chosen culture, as the app itself keeps it.
  // A companion's background is the data file's, and may be one no playable culture lists.
  slots.forEach((slot, index) => {
    if (!slot || slot.kind === 'companion') return;
    const culture = DATA.cultures.find((item) => item.id === slot.cultureId)!;
    if (!culture.backgroundIds.includes(slot.backgroundId)) {
      slots[index] = { ...slot, backgroundId: culture.backgroundIds[0] ?? slot.backgroundId };
    }
  });

  return build;
}

function toBase64Url(bytes: Uint8Array): string {
  let binary = '';
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function fromBase64Url(text: string): Uint8Array {
  if (text === '' || !/^[A-Za-z0-9_-]+$/.test(text)) throw bad();
  const padded = text.replace(/-/g, '+').replace(/_/g, '/');
  const binary = atob(padded + '='.repeat((4 - (padded.length % 4)) % 4));
  const bytes = new Uint8Array(binary.length);
  for (let index = 0; index < binary.length; index += 1) bytes[index] = binary.charCodeAt(index);
  return bytes;
}

function byteStream(bytes: Uint8Array): ReadableStream<Uint8Array> {
  // A plain byte stream, so the codec runs the same in a browser, in Node and in jsdom.
  return new ReadableStream<Uint8Array>({
    start(controller) {
      controller.enqueue(bytes);
      controller.close();
    },
  });
}

async function deflate(text: string): Promise<Uint8Array> {
  const bytes = byteStream(new TextEncoder().encode(text));
  const squeezed = bytes.pipeThrough(new CompressionStream('deflate-raw') as unknown as ReadableWritablePair<Uint8Array, Uint8Array>);
  return new Uint8Array(await new Response(squeezed).arrayBuffer());
}

async function inflate(bytes: Uint8Array): Promise<string> {
  const stream = byteStream(bytes);
  const opened = stream.pipeThrough(new DecompressionStream('deflate-raw') as unknown as ReadableWritablePair<Uint8Array, Uint8Array>);
  return new Response(opened).text();
}

async function readPayload(text: string): Promise<unknown> {
  try {
    return JSON.parse(await inflate(fromBase64Url(text)));
  } catch {
    throw bad();
  }
}

/** '1.' + base64url(deflate-raw(JSON of the wire layout)). */
export async function encodeBuild(b: Build): Promise<string> {
  const bytes = await deflate(JSON.stringify(toWire(b)));
  return `${VERSION}.${toBase64Url(bytes)}`;
}

export async function decodeBuild(s: string): Promise<{ build: Build; removed: Removal[]; sent: Build }> {
  const dot = s.indexOf('.');
  const version = dot === -1 ? s : s.slice(0, dot);
  if (/^\d+$/.test(version) && Number(version) > VERSION) throw new Error('newer version');
  if (!s.startsWith(`${VERSION}.`) || dot === -1) throw bad();

  const sentBuild = fromWire(await readPayload(s.slice(dot + 1)));
  const build = structuredClone(sentBuild);

  // The link's own text is cut to the app's limits, and every pick is checked against the rules
  // exactly as a live edit is, so an old link never breaks the sheet.
  const removed: Removal[] = [];
  build.notes = Array.from(build.notes).slice(0, BASES.notes).join('');
  build.slots = build.slots.map((slot) => {
    if (!slot) return null;
    const checked = sanitize({ ...slot, name: Array.from(slot.name).slice(0, BASES.name).join('') });
    removed.push(...checked.removed);
    return checked.character;
  });
  // The link's own build, before the check, so a notice can say what the check changed in it.
  return { build, removed, sent: sentBuild };
}
