#!/usr/bin/env node
/**
 * Slice 10, hand-off 1: the equipment items themselves.
 *
 * Reads four wiki Cargo tables (Item, Armor, Shield, Weapon), keeps the rows that an equipment
 * slot can take, downloads each icon and writes src/data/items.json.
 *
 * Run with `npm run import-items`. It is a long, paced job: the wiki refuses bursts, so every call
 * and every image waits. Progress goes to a log line and to a JSON checkpoint as it goes, so a job
 * that stops leaves a readable trail and can be resumed without repeating finished rows.
 *
 * Rules: nothing is invented. A value the wiki leaves blank stays blank or null and is listed in
 * the run's summary; the file says which table and which field each value came from.
 */
import { mkdir, readFile, rename, stat, writeFile } from 'node:fs/promises';
import { execFileSync } from 'node:child_process';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { stripWiki } from './wikitext.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const API = 'https://pillarsofeternity.fandom.com/api.php';
const WIKI = 'https://pillarsofeternity.fandom.com/wiki/';
const USER_AGENT = 'poe1-planner-import/1.0';
const WAIT_MS = 3000;
const RATE_WAIT_MS = 30000;
const RATE_TRIES = 6;
const OUT = 'src/data/items.json';
const CHECKPOINT = 'src/data/items.checkpoint.json';
const REGISTRY = 'scripts/item-id-registry.json';
const ICONS = 'public/icons';
const CURL = process.env.CURL ?? 'curl';
/** `--resume` reads the checkpoint and goes straight to the icons, without asking the wiki again. */
const RESUME = process.argv.includes('--resume');

/**
 * Where each JSON field comes from. The test suite reads this too, so the file cannot drift from
 * its sources without the provenance being updated.
 */
export const PROVENANCE = {
  id: 'scripts/item-id-registry.json (stable, assigned once per internal name, never reused)',
  name: 'Cargo name',
  icon: 'public/icons/<id>.png, downloaded from the Cargo icon file',
  slot: 'Item_poe1.equipment_slot (Fingers -> ring); Armor_poe1 -> armor; Shield_poe1 -> shield; Weapon_poe1.handing (One-handed -> weapon1h, else weapon2h)',
  type: 'Item_poe1.item_type, Armor_poe1.armor_type, Shield_poe1.shield_type, Weapon_poe1.weapon_type',
  unique: 'is_unique of the source table (yes/no)',
  effects: 'weapon: Weapon_poe1.damage + damage_type as the first line, then weapon_bonuses; shield: deflection_mod as Deflection +N, then shield_bonuses; armor: dr_base as DR N, then armor_bonuses; item: items are effects from item_bonuses, effects and enchantments (the wiki keeps bonus lines in any of the three; most body items use enchantments)',
  location: 'Cargo location, wiki markup removed, first 200 characters',
  wiki: 'the item page on the wiki, from its name',
};

const TABLES = {
  item: {
    table: 'Item_poe1',
    fields: ['name', 'icon', 'equipment_slot', 'item_type', 'is_unique', 'item_bonuses', 'effects', 'enchantments', 'location', 'internalname'],
    keep: (row) => SLOT_OF_EQUIPMENT_SLOT[text(row, 'equipment_slot')] !== undefined,
  },
  armor: {
    table: 'Armor_poe1',
    fields: ['name', 'icon', 'armor_type', 'is_unique', 'dr_base', 'armor_bonuses', 'location', 'internalname'],
    keep: () => true,
  },
  shield: {
    table: 'Shield_poe1',
    fields: ['name', 'icon', 'shield_type', 'is_unique', 'deflection_mod', 'shield_bonuses', 'location', 'internalname'],
    keep: () => true,
  },
  weapon: {
    table: 'Weapon_poe1',
    fields: ['name', 'icon', 'weapon_type', 'handing', 'is_unique', 'damage', 'damage_type', 'weapon_bonuses', 'location', 'internalname'],
    keep: () => true,
  },
};

const SLOT_OF_EQUIPMENT_SLOT = {
  Head: 'head',
  Neck: 'neck',
  Hands: 'hands',
  Fingers: 'ring',
  Feet: 'feet',
  Waist: 'waist',
};

/**
 * A location the wiki writes as a list keeps its meaning but not its markup: list markers (* and #),
 * [WM?] marker templates and stray ends go, and every sentence stays readable.
 */
export function plainLocation(raw) {
  return [...new Set(
    stripWiki(raw)
      .replace(/<\/?br\s*\/?>/gi, ' ')
      .replace(/\[WM\d[^\]]*\]/g, ' ')
      .split(/\*|#|;|\n/)
      .map((piece) => piece.replace(/\s+/g, ' ').replace(/^[\s:.,-]+|[\s:;]+$/g, '').trim())
      .filter((piece) => piece.length > 1),
  )].join(' ').slice(0, 200);
}

const warnings = [];
const blankFields = new Map();
let lastRequest = 0;

function warn(message) {
  warnings.push(message);
  console.log('warning: ' + message);
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function text(row, name) {
  const plain = name.replace(/_/g, ' ').trim();
  const camel = plain.replace(/ ([a-z])/g, (_, letter) => letter.toUpperCase());
  const value = row[camel] ?? row[plain] ?? '';
  if (Array.isArray(value)) return value.join(',');
  return String(value).trim();
}

async function request(params) {
  const url = new URL(API);
  for (const [key, value] of Object.entries({ format: 'json', ...params })) url.searchParams.set(key, value);
  for (let attempt = 0; attempt <= RATE_TRIES; attempt += 1) {
    const wait = lastRequest + WAIT_MS - Date.now();
    if (wait > 0) await sleep(wait);
    lastRequest = Date.now();
    try {
      const response = await fetch(url, { headers: { 'User-Agent': USER_AGENT } });
      if (!response.ok) throw new Error('HTTP ' + response.status);
      const body = await response.json();
      if (body.error) {
        if (body.error.code === 'ratelimited' && attempt < RATE_TRIES) {
          console.log('rate limited, waiting 30 s');
          await sleep(RATE_WAIT_MS);
          continue;
        }
        warn('wiki error ' + body.error.code + ': ' + (body.error.info ?? ''));
        return null;
      }
      return body;
    } catch (error) {
      warn('request failed (' + error.message + ')');
      await sleep(5000);
    }
  }
  return null;
}

async function cargo(spec) {
  const rows = [];
  for (let offset = 0; ; offset += 500) {
    const body = await request({ action: 'cargoquery', tables: spec.table, fields: spec.fields.join(','), limit: '500', offset: String(offset) });
    if (!body) {
      warn(spec.table + ': stopped at offset ' + offset);
      break;
    }
    const page = body.cargoquery ?? [];
    for (const entry of page) rows.push(entry.title);
    console.log(`${spec.table}: ${rows.length} rows`);
    if (page.length < 500) break;
  }
  return rows;
}

async function imageUrl(file) {
  const body = await request({ action: 'query', titles: 'File:' + file, prop: 'imageinfo', iiprop: 'url' });
  const page = body?.query?.pages?.[0];
  if (!page || page.missing) return null;
  return page.imageinfo?.[0]?.url ?? null;
}

const PNG = [0x89, 0x50, 0x4e, 0x47];
function isPng(bytes) {
  return PNG.every((byte, index) => bytes[index] === byte);
}
/** The image host serves WebP to modern callers and PNG to old ones; both are real images. */
function imageKind(bytes) {
  if (isPng(bytes)) return 'png';
  const riff = [0x52, 0x49, 0x46, 0x46].every((byte, index) => bytes[index] === byte);
  const webp = [0x57, 0x45, 0x42, 0x50].every((byte, index) => bytes[index + 8] === byte);
  return riff && webp ? 'webp' : null;
}

/** Downloads one icon with plain curl, never overwrites, and waits between images. */
async function downloadIcon(file, target) {
  try {
    await stat(target);
    return true;
  } catch {
    // not there yet
  }
  const url = await imageUrl(file);
  if (!url) {
    warn('icon ' + file + ': no file on the wiki');
    return false;
  }
  // The image host refuses Node's own fetch with 403 even with a browser identity; curl with the
  // wiki as referrer gets 200, so the image is fetched with curl and checked for the PNG signature.
  try {
    const staged = target + '.part';
    const status = execFileSync(CURL, ['-s', '-A', USER_AGENT, '-e', WIKI, '-o', staged, '-w', '%{http_code}', url], { encoding: 'utf8' }).trim();
    if (status !== '200') throw new Error('HTTP ' + status);
    const bytes = await readFile(staged);
    const kind = imageKind(bytes);
    if (!kind) throw new Error('not an image');
    const final = target.replace(/\.png$/, '.' + kind);
    await rename(staged, final);
    return final.endsWith('.png');
  } catch (error) {
    warn('icon ' + file + ' failed: ' + error.message);
    return false;
  }
}

/** effectLines builds the readable lines, with the wiki's own words and no invented numbers. */
export function effectLines(kind, row) {
  const lines = [];
  const bonus = (raw) => {
    const stripped = plainLocation(raw);
    for (const line of stripped.split(/\n|;/)) for (const piece of line.split(/\s*\|\s*|\s+\.\s+|\.\s+(?=[A-Z])/)) {
      const clean = piece.replace(/^\.+\s*/, '').trim();
      if (clean.length > 1) lines.push(clean);
    }
  };
  if (kind === 'weapon') {
    const damage = text(row, 'damage');
    const type = text(row, 'damage_type');
    if (damage !== '') lines.push('Damage ' + damage + (type ? ' ' + type : ''));
    bonus(text(row, 'weapon_bonuses'));
  } else if (kind === 'shield') {
    const deflection = text(row, 'deflection_mod');
    if (deflection !== '') lines.push('Deflection +' + deflection);
    bonus(text(row, 'shield_bonuses'));
  } else if (kind === 'armor') {
    const dr = text(row, 'dr_base');
    if (dr !== '' && dr !== '0') lines.push('DR ' + dr);
    bonus(text(row, 'armor_bonuses'));
  } else {
    bonus(text(row, 'item_bonuses'));
    bonus(text(row, 'effects'));
    bonus(text(row, 'enchantments'));
  }
  return [...new Set(lines)].slice(0, 8);
}

function noteBlank(kind, name, fields) {
  for (const f of fields) {
    const key = kind + '.' + f;
    blankFields.set(key, (blankFields.get(key) ?? 0) + 1);
  }
}

function wikiUrl(name) {
  return WIKI + encodeURIComponent(name.replace(/ /g, '_'));
}

async function writeCheckpoint(data) {
  await mkdir(join(ROOT, dirname(CHECKPOINT)), { recursive: true });
  await writeFile(join(ROOT, CHECKPOINT), JSON.stringify(data));
}

async function writeOut(records) {
  const sorted = [...records].sort((a, b) => (a.name.toLowerCase() < b.name.toLowerCase() ? -1 : a.name.toLowerCase() > b.name.toLowerCase() ? 1 : a.id - b.id));
  const payload = {
    source: 'PillarsofEternity wiki Cargo tables: Item_poe1, Armor_poe1, Shield_poe1, Weapon_poe1',
    provenance: PROVENANCE,
    items: sorted,
  };
  const path = join(ROOT, OUT);
  await writeFile(path + '.tmp', JSON.stringify(payload, null, 1) + '\n');
  await rename(path + '.tmp', path);
}

async function main() {
  const registry = JSON.parse(await readFile(join(ROOT, REGISTRY), 'utf8').catch(() => '{"items":{}}'));
  registry.items = registry.items ?? {};
  let next = Number(registry.next ?? 0);

  let records = [];
  const usedIcons = new Map();
  const usedNames = new Map();
  const perKind = {};

  if (RESUME) {
    const saved = JSON.parse(await readFile(join(ROOT, CHECKPOINT), 'utf8'));
    records = saved.records;
    console.log('resume: ' + records.length + ' records from the checkpoint');
  } else {
  for (const [kind, spec] of Object.entries(TABLES)) {
    const rows = await cargo(spec);
    perKind[kind] = 0;
    for (const row of rows) {
      const name = stripWiki(text(row, 'name')).trim();
      if (name === '') {
        noteBlank(kind, '', ['name']);
        continue;
      }
      if (!spec.keep(row)) continue;

      let slot;
      if (kind === 'item') slot = SLOT_OF_EQUIPMENT_SLOT[text(row, 'equipment_slot')];
      else if (kind === 'armor') slot = 'armor';
      else if (kind === 'shield') slot = 'shield';
      else slot = text(row, 'handing') === 'One-handed' ? 'weapon1h' : 'weapon2h';

      const internal = stripWiki(text(row, 'internalname')).trim() || name;
      const key = kind + ':' + internal;
      const duplicate = usedNames.get(name.toLowerCase());
      if (duplicate !== undefined && duplicate !== key) {
        // A name can appear in two source tables (a shield is not a weapon, but an item can be
        // listed twice); one record per name keeps the picker honest.
        warn('duplicate item name dropped: ' + name + ' (' + kind + ')');
        continue;
      }
      usedNames.set(name.toLowerCase(), key);

      const id = registry.items[key] ?? next++;
      registry.items[key] = id;

      const type = stripWiki(text(row, kind === 'item' ? 'item_type' : kind === 'armor' ? 'armor_type' : kind === 'shield' ? 'shield_type' : 'weapon_type')).trim();
      const unique = /^(yes|1|true)$/i.test(text(row, 'is_unique'));
      const effects = effectLines(kind, row);
      const locationRaw = plainLocation(text(row, 'location'));
      const location = Array.from(locationRaw).slice(0, 200).join('');

      const blanks = [];
      if (type === '') blanks.push('type');
      if (effects.length === 0) blanks.push('effects');
      if (locationRaw === '') blanks.push('location');
      if (blanks.length) noteBlank(kind, name, blanks);

      const source = text(row, 'icon').trim();
      if (source === '') noteBlank(kind, name, ['icon']);

      records.push({
        id,
        name,
        icon: 'icons/item-' + id + '.png',
        slot,
        type,
        unique,
        effects,
        location,
        wiki: wikiUrl(name),
      });
      perKind[kind] += 1;
    }
    await writeCheckpoint({ done: kind, registry, records });
    console.log(kind + ': ' + perKind[kind] + ' items kept');
  }
  }

  // Icons, one at a time, paced. Records are written out before the downloads so a stopped job
  // still leaves a complete data file and a half-filled icon folder it can resume.
  await writeOut(records);
  registry.next = next;
  if (!RESUME) await writeFile(join(ROOT, REGISTRY), JSON.stringify(registry, null, 1) + '\n');
  await mkdir(join(ROOT, ICONS), { recursive: true });

  let downloaded = 0;
  let failed = 0;
  for (const [index, record] of records.entries()) {
    const target = join(ROOT, ICONS, 'item-' + record.id + '.png');
    try {
      await stat(target);
      continue;
    } catch {
      // this one still needs fetching
    }
    const ok = await downloadIcon(record.source.icon, target);
    if (ok) downloaded += 1;
    else failed += 1;
    if (index % 25 === 0) {
      console.log(`icons ${downloaded} fetched, ${failed} failed, ${index + 1}/${records.length}`);
      await writeCheckpoint({ done: 'icons', registry, records });
    }
    await sleep(300);
  }
  await writeOut(records);

  const counts = {};
  for (const record of records) counts[record.slot] = (counts[record.slot] ?? 0) + 1;
  console.log('written ' + OUT + ': ' + records.length + ' items');
  console.log('per slot: ' + JSON.stringify(counts));
  console.log('icons: ' + downloaded + ' downloaded, ' + failed + ' failed');
  console.log('blank fields: ' + JSON.stringify(Object.fromEntries(blankFields)));
  if (warnings.length) console.log('warnings: ' + warnings.length);
}

if (process.argv[1] !== undefined && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch((error) => {
    console.error('import failed: ' + error.message);
    process.exitCode = 1;
  });
}
