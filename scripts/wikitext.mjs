/**
 * Shared helpers for turning the Pillars of Eternity wiki's text into plain text.
 * Order matters: links and templates are unwrapped before tags and quotes are stripped.
 */
export function stripWiki(text) {
  if (text === null || text === undefined) return '';
  let out = String(text);
  out = out.replace(/<br\s*\/?>(\s*)/gi, '\n');
  out = out.replace(/\[\[[^\]|]*\|([^\]]*)\]\]/g, '$1');
  out = out.replace(/\[\[([^\]]*)\]\]/g, '$1');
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
  out = out
    .split('\n')
    .map((line) => line.replace(/[ \t]+/g, ' ').trim())
    .join('\n');
  return out.trim();
}

export function splitList(text) {
  return stripWiki(text)
    .split(/[,;]/)
    .map((part) => part.trim())
    .filter((part) => part.length > 0);
}
