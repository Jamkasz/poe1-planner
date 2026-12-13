/**
 * Shared helpers for turning the Pillars of Eternity wiki's text into plain text.
 * Order matters: links and templates are unwrapped before tags and quotes are stripped.
 */

/**
 * One inline icon leaves "x16px|text-top|link=Name|Label" behind. Icons touch each other, so a
 * label can end with the next icon's prefix ("Piercex18px|link=Corrode|Corrode"). The size may
 * omit its "x" ("20px|link=Currency|Copper pands (cp)") and a class may take the label's place
 * ("20px|link=Currency|Copper pands (cp)|class=currency-cp1-icon").
 */
const ICON_LINK =
  /x\d+px\|(?:[a-z-]+\|)*link=([^|)\]\n]+)\|([^|)\]\n;]*)(?=[|)\]\n;]|$)/g;

/**
 * A currency icon the rule above misses: the size may lack its "x" and a class may take the label's
 * place ("20px|link=Currency|Copper pands (cp)|class=currency-cp1-icon"). Its name holds the bracket,
 * so the price that follows stays with it: "...for Copper pands (cp)3,200".
 */
const CURRENCY_ICON =
  /[[({x]?\d+px\|(?:[a-z-]+\|)*link=(?:Currency|Cp)\|([^|)\]\n]+(?:\([^()\n]+\))?)/gi;

export function stripWiki(text) {
  if (text === null || text === undefined) return '';
  let out = String(text);
  out = out.replace(/(?<=\))\|class=currency-cp1-icon/gi, '');
  out = out.replace(/(?<=\))\|(?=\d)/gi, '');
  out = out.replace(/(?<=Currency)\|class=currency-cp1-icon(?=\d)/gi, '');
  out = out.replace(/<br\s*\/?>(\s*)/gi, '\n');
  out = out.replace(CURRENCY_ICON, (_match, label) => label.replace(/&lbrace;/gi, '(').replace(/&rbrace;/gi, ')'));
  // Stat icons come as [[18px|Fire damage]] inside a link, or as a bare x16px|link=X|Y after a
  // number ("+5 x16px|link=Accuracy|Accuracy"). Keep the visible label only.
  out = out.replace(/\[\[[^\]|]*\|([^\]]*)\]\]/g, '$1');
  out = out.replace(/\[\[([^\]]*)\]\]/g, '$1');
  for (let guard = 0; guard < 100; guard += 1) {
    const match = ICON_LINK.exec(out);
    ICON_LINK.lastIndex = 0;
    if (!match) break;
    const index = match.index;
    const name = match[1];
    let label = match[2];
    const after = index + match[0].length;
    if (label === '') {
      // An empty label means a bracket follows at once: "... link=Deflection||Deflection)".
      const close = out.indexOf(')', index);
      label = close === -1 ? '' : out.slice(after + 1, close);
    }
    let end = after;
    // The label usually repeats the name ("Accuracy") or continues it ("Damage Reduction (DR)"), and
    // a bracket after the name closes a parenthesised clause, not the label.
    if (out[after] === '(' && label.length >= name.length) end = after + 1 + label.length;
    out = out.slice(0, index) + label + out.slice(end);
  }
  out = out.replace(/x\d+px\|[a-z-]+\|/gi, '');
  out = out.replace(/\|class=[a-z-]+/gi, '');
  // Templates nest ({{tooltip|{{poe1}}|x}}), so unwrap the innermost ones twice.
  for (let depth = 0; depth < 2; depth += 1) {
    if (!/\{\{[^{}]*\}\}/.test(out)) break;
    out = out.replace(/\{\{[^{}]*\}\}/g, (template) => {
      const inner = template.slice(2, -2);
      const parts = inner.split('|');
      return parts.length > 1 ? parts[parts.length - 1] : '';
    });
  }
  out = out.replace(/'''/g, '');
  out = out.replace(/''/g, '');
  out = out.replace(/<\/?[a-z][^>]*>/gi, '');
  out = out.replace(/&nbsp;/gi, ' ');
  out = out
    .split('\n')
    .map((line) => line.replace(/\u00a0/g, ' ').replace(/[ \t]+/g, ' ').trim())
    .join('\n');
  return out.trim();
}

export function splitList(text) {
  return stripWiki(text)
    .split(/[,;]/)
    .map((part) => part.trim())
    .filter((part) => part.length > 0);
}
