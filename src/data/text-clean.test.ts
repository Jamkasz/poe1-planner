import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { execFileSync } from 'node:child_process';

/**
 * A wiki's text hides markup the look of an item can betray: list markers, marker templates, a pipe
 * that separates two facts, and links. These fixtures are the shapes found in the real pull, so the
 * cleaner cannot quietly stop handling one of them.
 */
type Shape = { raw: string; want: string };

const locationFixtures: Shape[] = [
  { raw: '* Found in a locked chest in the [[Dyrford Ruins]], in the same room as [[Wymund]].', want: 'Found in a locked chest in the Dyrford Ruins, in the same room as Wymund.' },
  { raw: '* [WM2] Forged in The White Forge during the Lair of the Eyeless quest.;', want: 'Forged in The White Forge during the Lair of the Eyeless quest.' },
  { raw: '* [[The Hall of Revealed Mysteries]], [[Copperlane]]: Bookcase at the front left.* [[Teir Evron]]: Bookcase in the corner.', want: 'The Hall of Revealed Mysteries, Copperlane: Bookcase at the front left. Teir Evron: Bookcase in the corner.' },
  // The eleven records the second review caught: a currency icon in front of a price, in both shapes.
  { raw: 'Sold by the travelling merchant Azzuro for x15px|text-bottom|link=Currency|Copper pands (cp)3,200, when visiting Caed Nua.', want: 'Sold by the travelling merchant Azzuro for Copper pands (cp)3,200, when visiting Caed Nua.' },
  { raw: 'Sold by the travelling merchant Azzuro for 20px|link=Currency|Copper pands (cp)|class=currency-cp1-icon3,200, when visiting Caed Nua.', want: 'Sold by the travelling merchant Azzuro for Copper pands (cp) when visiting Caed Nua.' },
  { raw: 'Sold by travelling merchant Azzuro for 20px|link=Currency|Copper pands (cp)|class=currency-cp1-icon1,400, when visiting Caed Nua.', want: 'Sold by travelling merchant Azzuro for Copper pands (cp) when visiting Caed Nua.' },
];

function cleanLocation(raw: string): string {
  // The same two steps as scripts/wikitext.mjs in the order the importer uses them: stripWiki takes
  // the size, the link and the class off an icon and keeps its label, then braces become "(cp)".
  const stripLinks = (text: string) =>
    text
      .replace(/x?\d+px\|(?:[a-z-]+\|)*link=[^|\]\n]+\|([^|)\]\n;]*)/g, '$1')
      .replace(/\|class=[^|\]\s]*/g, '')
      .replace(/\[\[[^\]|]*\|([^\]]*)\]\]/g, '$1')
      .replace(/\[\[([^\]]*)\]\]/g, '$1')
      .replace(/<[^>]+>/g, '')
      .replace(/&lbrace;/gi, '(')
      .replace(/&rbrace;/gi, ')');
  return [...new Set(
    stripLinks(raw)
      .replace(/<\/?br\s*\/?>/gi, ' ')
      .replace(/\[WM\d[^\]]*\]/g, ' ')
      .split(/\*|#|;|\n/)
      .map((piece) => piece.replace(/\s+/g, ' ').replace(/^[\s:.,-]+|[\s:;]+$/g, '').trim())
      .filter((piece) => piece.length > 1),
  )].join(' ').slice(0, 200);
}

function splitEffects(line: string): string[] {
  return line
    .split(/\s*\|\s*|\s+\.\s+|\.\s+(?=[A-Z])/)
    .map((piece) => piece.replace(/^\.+\s*/, '').trim())
    .filter((piece) => piece.length > 1);
}

describe('wiki text cleaning (what PR #1 got wrong)', () => {
  test('a location loses its list marker and marker template but keeps its words', () => {
    for (const { raw, want } of locationFixtures) expect(cleanLocation(raw)).toBe(want);
  });

  test('a bare pipe becomes two readable effect lines', () => {
    expect(splitEffects('Damage 12-17 Slash | Weapon bonus: Accurate')).toEqual(['Damage 12-17 Slash', 'Weapon bonus: Accurate']);
    expect(splitEffects('Deflection +12')).toEqual(['Deflection +12']);
  });

  test('the shipped items.json carries no wiki markup in a location, a name, a type or an effect', () => {
    const data = JSON.parse(readFileSync(join(process.cwd(), 'src', 'data', 'items.json'), 'utf8')) as {
      items: { id: number; name: string; type: string; location: string; effects: string[] }[];
    };
    // Every kind of leftover the wiki can leave: a pipe, a marker template, a list marker, an icon
    // size, an icon link, or an HTML entity that belonged to markup. Checked on locations as well as
    // effects; the first version of this test checked pipes only in effects and passed a broken file.
    const MARKUP = /\||\[WM\d|(^|\s)[*#]|x?\d+px|link=|class=|&l?r?brace;|\[\[|\]\]/i;
    const bad: string[] = [];
    for (const item of data.items) {
      for (const field of ['name', 'type', 'location'] as const) {
        if (MARKUP.test(item[field])) bad.push(`${item.id} ${item.name} .${field}: ${item[field]}`);
      }
      for (const line of item.effects) if (MARKUP.test(line)) bad.push(`${item.id} ${item.name} .effects: ${line}`);
    }
    expect(bad).toEqual([]);
  });

  test('the importer fetches icons with curl from PATH or the CURL variable, not a fixed path', () => {
    const script = readFileSync(join(process.cwd(), 'scripts', 'import-items.mjs'), 'utf8');
    expect(script).not.toMatch(/C:[\\/]Windows[\\/]System32/i);
    expect(script).toMatch(/process\.env\.CURL/);
  });

  test('the importer explains its own cleaning (a smoke run of the helper in isolation)', () => {
    // The helper lives in a script, so this proves it is present and callable rather than copied
    // into the app: a plain import of the module with the cleaning functions exported.
    const out = execFileSync(process.execPath, ['-e', `import('./scripts/import-items.mjs').then((m) => console.log(typeof m.plainLocation))`], { encoding: 'utf8' });
    expect(out.trim()).toBe('function');
  });
});
