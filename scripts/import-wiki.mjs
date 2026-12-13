#!/usr/bin/env node
/**
 * Fetches abilities, talents, icons and the culture and background emblems from the Pillars of
 * Eternity wiki and writes src/data/abilities.json, src/data/talents.json and public/icons/*.
 *
 * Plain Node with global fetch: no dependencies. Run with `npm run import-data`.
 * The wiki rate-limits, so requests are spaced out. A failed request or download is a
 * warning that the run prints and records, never a reason to invent data.
 */
import { mkdir, readFile, readdir, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { stripWiki, splitList } from './wikitext.mjs';
import { applyOverrides } from './overrides.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const API = 'https://pillarsofeternity.fandom.com/api.php';
const WIKI = 'https://pillarsofeternity.fandom.com/wiki/';
const USER_AGENT = 'poe1-planner-import/1.0';
/** The image host answers 403 to a command-line agent; a browser string plus the wiki Referer works. */
const BROWSER_AGENT =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/125.0 Safari/537.36';
const WAIT_MS = 3000;
const RATE_WAIT_MS = 30000;
const RATE_TRIES = 5;

const CLASS_NAMES = [
  'Barbarian',
  'Chanter',
  'Cipher',
  'Druid',
  'Fighter',
  'Monk',
  'Paladin',
  'Priest',
  'Ranger',
  'Rogue',
  'Wizard',
];
const TALENT_TYPES = new Set(['Class', 'Cross-class', 'Defensive', 'Offensive', 'Utility']);
const SPELL_CLASSES = new Set(['Priest', 'Druid']);
/**
 * Druid abilities that come with one spirit form. Three of them are marked Automatic on the wiki
 * and two (the bear's roar, the wolf's knock down) are not marked at all, so both are listed here
 * rather than trusting the learn_type column. overrides.json then ties each one to its form.
 */
const SPIRIT_FORM_EFFECTS = new Set([
  'Druid Bear Terrifying Roar',
  'Druid Boar Regeneration',
  'Cat Flurry Attack',
  'Druid Stag Carnage',
  'Druid Stag Defenses',
  'Knock Down',
]);
const CHANTER_TIERS = { 1: 1, 2: 5, 3: 9, 4: 13, 5: 15 };

const warnings = [];
let lastRequest = 0;
let done = 0;

function warn(message) {
  warnings.push(message);
  console.warn('warning: ' + message);
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function readJson(path) {
  return JSON.parse(await readFile(join(ROOT, path), 'utf8'));
}

/** `--dry-run` reads and maps everything, then prints the counts and exits without writing. */
const DRY_RUN = process.argv.includes('--dry-run');

async function emit(name, data) {
  if (!DRY_RUN) await writeFile(join(ROOT, name), data);
}

async function request(params) {
  const url = new URL(API);
  for (const [key, value] of Object.entries({ format: 'json', ...params })) {
    url.searchParams.set(key, value);
  }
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
      warn('request failed (' + error.message + '): ' + decodeURIComponent(url.search).slice(0, 160));
      return null;
    }
  }
  return null;
}

/** Pages a Cargo table 500 rows at a time. */
async function cargo(table, fields, where) {
  const rows = [];
  for (let offset = 0; ; offset += 500) {
    const body = await request({
      action: 'cargoquery',
      tables: table,
      fields: fields.join(','),
      where,
      limit: '500',
      offset: String(offset),
    });
    if (!body) break;
    const page = body.cargoquery ?? [];
    for (const item of page) rows.push(item.title);
    if (page.length < 500) break;
  }
  console.log(`${table}: ${rows.length} rows fetched`);
  return rows;
}

function field(row, name) {
  const plain = name.replace(/_/g, ' ').trim();
  const camel = plain.replace(/ ([a-z])/g, (_, letter) => letter.toUpperCase());
  const value = row[camel] ?? row[plain] ?? '';
  // Cargo turns list fields (class, subclass, talent_type) into comma-joined lists.
  if (Array.isArray(value)) return value.join(',');
  return String(value).trim();
}

function wikiUrl(name) {
  return WIKI + encodeURIComponent(name.replace(/ /g, '_'));
}

/** The wiki treats `barbarian passive icon.png` and `Barbarian passive icon.png` as one file. */
function iconName(raw) {
  const file = raw.replace(/ /g, '_');
  return file.charAt(0).toUpperCase() + file.slice(1);
}

function toNumber(value, fallback) {
  const n = Number(value);
  return value !== '' && Number.isFinite(n) ? n : fallback;
}

/** Tier unlock levels from the plan: wizard, cipher, druid and priest use 2t-1; chanter its table. */
function unlockLevel(classKey, tier) {
  return classKey === 'chanter' ? CHANTER_TIERS[tier] ?? null : 2 * tier - 1;
}

/**
 * The wiki's own word wins ("3 per encounter"); a blank restoration keeps the bare count, so an
 * encounter power whose restoration field is empty never shows up as "3 per rest".
 */
export function formatUses(uses, restoration) {
  if (uses === '') return '';
  return restoration === '' ? uses : uses + ' per ' + restoration.toLowerCase();
}

/** Only the emblems still missing on disk, so a second run downloads nothing and never overwrites. */
export function emblemsToFetch(entries, existing) {
  return entries.filter((entry) => entry.icon !== '' && !existing.has(entry.icon));
}

function lines(text) {
  return stripWiki(text)
    .split('\n')
    .map((line) => line.trim())
    .filter((line) => line.length > 0);
}

function sortRegistry(map) {
  return Object.fromEntries(Object.entries(map).sort((a, b) => a[1] - b[1]));
}

async function main() {
  const classes = await readJson('src/data/classes.json');
  const races = await readJson('src/data/races.json');
  const cultures = await readJson('src/data/cultures.json');
  const backgrounds = await readJson('src/data/backgrounds.json');
  const registry = await readJson('scripts/ability-id-registry.json');
  const overrides = await readJson('scripts/overrides.json');

  const classByName = new Map(classes.map((klass) => [klass.name, klass]));
  const paladin = classes.find((klass) => klass.key === 'paladin');

  // Abilities ------------------------------------------------------------------
  const classFilter = CLASS_NAMES.map((name) => `class="${name}"`).join(' OR ');
  const abilityRows = await cargo(
    'Ability_poe1',
    [
      'name',
      'icon',
      'description',
      'class',
      'activation',
      'ability_type',
      'ability_level',
      'learn_type',
      'learn_level',
      'effects',
      'uses',
      'restoration',
      'internalname',
    ],
    `(${classFilter}) AND (learn_type="Optional" OR learn_type="Automatic")`,
  );

  const abilities = [];
  for (const row of abilityRows) {
    const name = field(row, 'name');
    const klass = classByName.get(field(row, 'class'));
    if (!klass) {
      warn(`ability ${name}: unknown class "${field(row, 'class')}"`);
      continue;
    }
    const rawKind = field(row, 'ability_type').toLowerCase();
    const kind = rawKind === '' ? 'ability' : rawKind;
    const tier = field(row, 'ability level') === '' ? null : toNumber(field(row, 'ability level'), null);
    const automatic =
      field(row, 'learn type') === 'Automatic' ||
      // A druid picks one first level spell at creation and gains every higher tier. A priest
      // learns each tier's spells while leveling, so only the druid is a first level pick.
      (klass.key === 'druid' && kind === 'spell' && tier !== null && field(row, 'learn type') !== 'Optional') ||
      (SPELL_CLASSES.has(klass.name) && kind === 'spell' && tier !== null && tier > 1) ||
      // The druid's spirit form effects (Terrifying Roar, Knock Down) carry no learn type at all.
      SPIRIT_FORM_EFFECTS.has(name);
    const learnLevel =
      tier !== null ? unlockLevel(klass.key, tier) : toNumber(field(row, 'learn level'), 1);
    const uses = field(row, 'uses');
    const restoration = field(row, 'restoration');
    const internalName = field(row, 'internalname');
    abilities.push({
      key: internalName !== '' ? internalName : name,
      record: {
        name,
        icon: field(row, 'icon') === '' ? '' : iconName(field(row, 'icon')),
        classId: klass.id,
        kind,
        tier,
        learnLevel: learnLevel ?? 1,
        learn: automatic ? 'auto' : 'pick',
        subId: null,
        activation: stripWiki(field(row, 'activation')),
        uses: formatUses(uses, restoration),
        effects: lines(field(row, 'effects')),
        description: stripWiki(field(row, 'description')),
        wiki: wikiUrl(name),
      },
    });
  }

  // Talents --------------------------------------------------------------------
  const talentRows = await cargo(
    'Talent_poe1',
    [
      'name',
      'icon',
      'description',
      'class',
      'subclass',
      'talent_type',
      'general_req',
      'learn_type',
      'learn_level',
      'talent_modifies',
      'effects',
      'internalname',
    ],
    'learn_type="Optional"',
  );

  const talents = [];
  const droppedTypes = new Map();
  for (const row of talentRows) {
    const name = field(row, 'name');
    const talentType = field(row, 'talent type');
    if (!TALENT_TYPES.has(talentType)) {
      const label = talentType === '' ? '(empty)' : talentType;
      droppedTypes.set(label, (droppedTypes.get(label) ?? 0) + 1);
      continue;
    }
    const classIds = [];
    for (const className of splitList(field(row, 'class'))) {
      const klass = classByName.get(className);
      if (!klass) {
        warn(`talent ${name}: unknown class "${className}"`);
        continue;
      }
      if (!classIds.includes(klass.id)) classIds.push(klass.id);
    }
    const notMatch = field(row, 'general req').match(/Not an? \[\[(\w+)\]\]/);
    const notClassId = notMatch ? classByName.get(notMatch[1])?.id ?? null : null;
    if (notMatch && notClassId === null) warn(`talent ${name}: excludes unknown class "${notMatch[1]}"`);
    const subclass = stripWiki(field(row, 'subclass'));
    const subId = subclass === '' ? null : paladin.sub.options.find((option) => option.name === subclass)?.id ?? null;
    if (subclass !== '' && subId === null) warn(`talent ${name}: unknown paladin order "${subclass}"`);
    const internalName = field(row, 'internalname');
    talents.push({
      key: internalName !== '' ? internalName : name,
      record: {
        name,
        icon: field(row, 'icon') === '' ? '' : iconName(field(row, 'icon')),
        group: talentType,
        classIds,
        notClassId,
        subId,
        minLevel: toNumber(field(row, 'learn level'), 2),
        requiresAbilityIds: [],
        requiresTalentIds: [],
        excludesTalentIds: [],
        effects: lines(field(row, 'effects')),
        description: stripWiki(field(row, 'description')),
        wiki: wikiUrl(name),
      },
      modifies: splitList(field(row, 'talent modifies')),
    });
  }
  if (droppedTypes.size > 0) {
    const labels = [...droppedTypes].map(([label, count]) => `${label}: ${count}`).join(', ');
    console.log('dropped talent types (not in the five allowed): ' + labels);
  }

  // Overrides ------------------------------------------------------------------
  // Throws on any name it cannot resolve, before a single output file is written.
  const { keptAbilities, keptTalents, resolveHandRequirements } = applyOverrides({
    abilities,
    talents,
    overrides,
    classes,
  });
  const talentByName = new Map(keptTalents.map((entry) => [entry.record.name, entry.record]));

  // Ids: internal name (or name) keeps its number forever -----------------------
  const assignIds = (kind, entries) => {
    const map = registry[kind];
    let max = Math.max(0, ...Object.values(map));
    for (const entry of entries) {
      if (map[entry.key] === undefined) {
        max += 1;
        map[entry.key] = max;
      }
      entry.record.id = map[entry.key];
    }
    registry[kind] = sortRegistry(map);
  };
  assignIds('abilities', keptAbilities);
  assignIds('talents', keptTalents);

  // Overrides that name an ability by hand, resolved once ids exist -------------
  // Druid and Fighter both have a Knock Down, and an automatic ability's classId is not final
  // until ids are assigned, so the class match waits for this point.
  resolveHandRequirements(keptTalents);

  // Requirements that talent_modifies names -------------------------------------
  for (const entry of keptTalents) {
    for (const ref of entry.modifies) {
      const ability = keptAbilities.find(
        (candidate) =>
          candidate.record.name === ref &&
          candidate.record.learn === 'pick' &&
          entry.record.classIds.includes(candidate.record.classId),
      );
      if (ability) {
        entry.record.requiresAbilityIds.push(ability.record.id);
      } else if (talentByName.has(ref)) {
        entry.record.requiresTalentIds.push(talentByName.get(ref).id);
      }
    }
  }

  // Sanity checks --------------------------------------------------------------
  const checkUnique = (kind, entries) => {
    const seen = new Map();
    for (const entry of entries) {
      const { id } = entry.record;
      if (seen.has(id)) {
        throw new Error(`${kind} share id ${id}: "${seen.get(id)}" and "${entry.record.name}" (check internal names)`);
      }
      seen.set(id, entry.record.name);
    }
  };
  checkUnique('abilities', keptAbilities);
  checkUnique('talents', keptTalents);
  for (const klass of classes) {
    if (!keptAbilities.some((entry) => entry.record.classId === klass.id)) {
      throw new Error(`class ${klass.name} has zero abilities`);
    }
  }

  // Data files -----------------------------------------------------------------
  const abilityRecords = keptAbilities
    .map((entry) => entry.record)
    .sort((a, b) => a.classId - b.classId || a.learnLevel - b.learnLevel || a.name.localeCompare(b.name));
  const talentRecords = keptTalents
    .map((entry) => entry.record)
    .sort((a, b) => a.group.localeCompare(b.group) || a.name.localeCompare(b.name) || a.id - b.id);
  await emit('src/data/abilities.json', JSON.stringify(abilityRecords, null, 2) + '\n');
  await emit('src/data/talents.json', JSON.stringify(talentRecords, null, 2) + '\n');
  await emit('scripts/ability-id-registry.json', JSON.stringify(registry, null, 2) + '\n');
  // A copy of the registered ids, so a test can prove the data and the registry agree.
  const registered = JSON.stringify(
    {
      abilities: [...new Set(Object.values(registry.abilities))].sort((a, b) => a - b),
      talents: [...new Set(Object.values(registry.talents))].sort((a, b) => a - b),
    },
    null,
    2,
  );
  await emit('src/data/ability-ids.json', registered + '\n');
  // Icons ----------------------------------------------------------------------
  const iconDir = join(ROOT, 'public/icons');
  await mkdir(iconDir, { recursive: true });
  const existing = new Set(await readdir(iconDir));
  const abilityIcons = new Set(
    [...abilityRecords, ...talentRecords].map((record) => record.icon).filter((icon) => icon !== ''),
  );
  let failed = 0;
  for (const file of [...abilityIcons].sort()) {
    if (existing.has(file)) continue;
    if (DRY_RUN) continue;
    if (await downloadIcon(file, join(iconDir, file))) done += 1;
    else failed += 1;
  }
  for (const entry of [...classes, ...races].filter((entry) => entry.icon !== '')) {
    if (existing.has(entry.icon)) continue;
    const file = entry.group ? RACE_ICON[entry.group] : await pageIconFile(entry.name);
    if (!file) {
      warn(`class/race page ${entry.name}: no icon= file found, fallback stays`);
      failed += 1;
      continue;
    }
    if (DRY_RUN) continue;
    if (await downloadIcon(file, join(iconDir, entry.icon))) done += 1;
    else failed += 1;
  }
  // Culture and background emblems -------------------------------------------------
  // The data holds the wiki file name itself, so there is no mapping to drift. Midwife, Trapper,
  // Eir Glanfath and Naasitaq have no file on the wiki and keep an empty icon.
  const emblemEntries = [...cultures, ...backgrounds].filter((entry) => entry.icon !== '');
  const emblemTodo = emblemsToFetch(emblemEntries, existing);
  let emblemFetched = 0;
  for (const entry of emblemTodo) {
    if (DRY_RUN) continue;
    if (await downloadEmblem(entry.icon, join(iconDir, entry.icon))) {
      done += 1;
      emblemFetched += 1;
    } else {
      failed += 1;
    }
  }
  const emblemsPresent = emblemEntries.length - emblemTodo.length + emblemFetched;
  // Companion portraits ---------------------------------------------------------
  // The wiki files are JPEGs; they are saved under the plan's `portrait-<name>.png` names.
  const portraits = [
    ['Aloth-portrait.jpg', 'portrait-aloth.png'],
    ['Eder-portrait.jpg', 'portrait-eder.png'],
    ['durance-portrait.jpg', 'portrait-durance.png'],
    ['Kana-rua-portrait.jpg', 'portrait-kana-rua.png'],
    ['sagani-portrait.jpg', 'portrait-sagani.png'],
    ['grieving-mother-portrait.jpg', 'portrait-grieving-mother.png'],
    ['Hiravias-portrait.jpg', 'portrait-hiravias.png'],
    ['Pallegina-portrait.jpg', 'portrait-pallegina.png'],
    ['portrait_zahua_lg.png', 'portrait-zahua.png'],
    ['portrait_devil_of_caroc_lg.png', 'portrait-devil-of-caroc.png'],
    ['portrait_maneha_lg.png', 'portrait-maneha.png'],
  ];
  let portraitsPresent = 0;
  for (const [file, name] of portraits) {
    if (existing.has(name)) {
      portraitsPresent += 1;
      continue;
    }
    if (DRY_RUN) continue;
    if (await downloadPortrait(file, join(iconDir, name))) {
      done += 1;
      portraitsPresent += 1;
    } else {
      failed += 1;
    }
  }
  const iconCount = (await readdir(iconDir)).filter((name) => name !== 'NOTICE.txt').length;

  if (DRY_RUN) {
    const keyOf = (classId) => classes.find((klass) => klass.id === classId)?.key ?? '?';
    const count = (fn) => abilityRecords.filter(fn).length;
    const pick = (key, kind) =>
      count((r) => r.learn === 'pick' && keyOf(r.classId) === key && r.kind === kind);
    const auto = (key) => count((r) => r.learn === 'auto' && r.tier !== null && keyOf(r.classId) === key);
    console.log(
      `dry run: wizard spell ${pick('wizard', 'spell')}, cipher power ${pick('cipher', 'power')}, ` +
        `chanter invocation ${pick('chanter', 'invocation')}, chanter phrase ${pick('chanter', 'phrase')}, ` +
        `druid auto tiered ${auto('druid')}, priest auto tiered ${auto('priest')}`,
    );
    for (const klass of classes) {
      const rows = abilityRecords.filter((r) => r.classId === klass.id);
      console.log(
        `  ${klass.key}: ${rows.length} (pick ${rows.filter((r) => r.learn === 'pick').length}, ` +
          `auto ${rows.filter((r) => r.learn === 'auto').length})`,
      );
      const kinds = new Map();
      for (const row of rows) kinds.set(row.kind, (kinds.get(row.kind) ?? 0) + 1);
      console.log(`    kinds: ${[...kinds].map(([kind, n]) => `${kind} ${n}`).join(', ')}`);
    }
    console.log('first ability row: ' + JSON.stringify(Object.entries(abilityRows[0] ?? {})));
    for (const row of abilityRecords.filter((r) => r.classId === 8 && r.kind === 'spell')) {
      console.log(`  priest ${row.tier} lv${row.learnLevel} ${row.name}`);
    }
    console.log(`talent groups: ${[...new Set(talentRecords.map((r) => r.group))].join(', ')}`);
    return;
  }

  console.log(
    `abilities: ${abilityRecords.length}, talents: ${talentRecords.length}, icons: ${iconCount} ` +
      `(downloaded ${done}, failed ${failed}), emblems: ${emblemsPresent}/${emblemEntries.length} present, ` +
      `portraits: ${portraitsPresent}/${portraits.length} present`,
  );
  if (warnings.length > 0) console.log(`warnings: ${warnings.length} (listed above)`);
}

/** Direct image address from the API; the wiki's Special:FilePath redirect answers 403 to scripts. */
async function imageUrl(file) {
  const body = await request({
    action: 'query',
    prop: 'imageinfo',
    iiprop: 'url',
    formatversion: '2',
    titles: 'File:' + file,
  });
  const page = body?.query?.pages?.[0];
  if (!page || page.missing) return null;
  return page.imageinfo?.[0]?.url ?? null;
}

/**
 * A Cloudflare challenge is served as HTML with an image-ish name sometimes, so the bytes decide:
 * only a PNG signature or a RIFF....WEBP header may be saved as an emblem.
 */
export function isEmblemImage(bytes) {
  const startsWith = (signature, offset = 0) =>
    signature.every((byte, index) => bytes[offset + index] === byte);
  if (startsWith([0x89, 0x50, 0x4e, 0x47])) return true;
  return startsWith([0x52, 0x49, 0x46, 0x46]) && startsWith([0x57, 0x45, 0x42, 0x50], 8);
}

/** Emblems need a browser identity; the ability icons keep downloadIcon. Never overwrites a file. */
async function downloadEmblem(file, target) {
  const url = await imageUrl(file);
  if (!url) {
    warn(`emblem ${file}: no file on the wiki`);
    return false;
  }
  try {
    const response = await fetch(url, {
      headers: { 'User-Agent': BROWSER_AGENT, Referer: WIKI },
    });
    if (!response.ok) throw new Error('HTTP ' + response.status);
    const type = response.headers.get('content-type') ?? '';
    if (!type.startsWith('image/')) throw new Error('not an image (' + type + ')');
    const bytes = Buffer.from(await response.arrayBuffer());
    if (!isEmblemImage(bytes)) throw new Error('not a PNG or WebP file (' + type + ')');
    await writeFile(target, bytes);
    return true;
  } catch (error) {
    warn(`emblem ${file} failed: ${error.message}`);
    return false;
  }
}

/** The wiki's companion portraits are JPEGs or PNGs; they keep the plan's .png names. */
function isPortraitImage(bytes) {
  const jpeg = bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff;
  return jpeg || isEmblemImage(bytes);
}

/** Portraits need the same browser identity as emblems. Never overwrites a file. */
async function downloadPortrait(file, target) {
  const url = await imageUrl(file);
  if (!url) {
    warn(`portrait ${file}: no file on the wiki`);
    return false;
  }
  try {
    const response = await fetch(url, {
      headers: { 'User-Agent': BROWSER_AGENT, Referer: WIKI },
    });
    if (!response.ok) throw new Error('HTTP ' + response.status);
    const type = response.headers.get('content-type') ?? '';
    if (!type.startsWith('image/')) throw new Error('not an image (' + type + ')');
    const bytes = Buffer.from(await response.arrayBuffer());
    if (!isPortraitImage(bytes)) throw new Error('not a JPEG or PNG file (' + type + ')');
    await writeFile(target, bytes);
    return true;
  } catch (error) {
    warn(`portrait ${file} failed: ${error.message}`);
    return false;
  }
}

async function downloadIcon(file, target) {
  const url = await imageUrl(file);
  if (!url) {
    warn(`icon ${file}: no file on the wiki`);
    return false;
  }
  try {
    // Fandom's image host answers 403 without a referrer from the same site.
    const response = await fetch(url, {
      headers: { 'User-Agent': USER_AGENT, Referer: WIKI },
    });
    if (!response.ok) throw new Error('HTTP ' + response.status);
    const type = response.headers.get('content-type') ?? '';
    if (!type.startsWith('image/')) throw new Error('not an image (' + type + ')');
    await writeFile(target, Buffer.from(await response.arrayBuffer()));
    return true;
  } catch (error) {
    warn(`icon ${file} failed: ${error.message}`);
    return false;
  }
}

/**
 * The race pages carry no single icon: the wiki's race-table icons are named Race_<family>_icon.png
 * (Race_human_icon.png for Humans). Per-race variants are not on the wiki, so every race in a
 * family uses its family icon, saved under the JSON's own file name.
 */
const RACE_ICON = {
  Human: 'Race_human_icon.png',
  Elf: 'Race_elf_icon.png',
  Dwarf: 'Race_dwarf_icon.png',
  Aumaua: 'Race_aumaua_icon.png',
  Orlan: 'Race_orlan_icon.png',
  Godlike: 'Race_godlike_icon.png',
};

/** Class pages carry `|icon = <name>-icon.png` in their infobox. */
async function pageIconFile(page) {
  const body = await request({ action: 'parse', page, prop: 'wikitext', formatversion: '2' });
  const wikitext = body?.parse?.wikitext ?? '';
  const match = wikitext.match(/\|\s*icon\s*=\s*([^\n|]+)/i);
  if (!match) return null;
  const file = stripWiki(match[1]).trim();
  return file === '' ? null : file;
}

if (process.argv[1] !== undefined && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch((error) => {
    console.error('import failed: ' + error.message);
    process.exitCode = 1;
  });
}
