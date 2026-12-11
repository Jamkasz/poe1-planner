export function rowEffect(lines: string[]): string | null {
  const effects = lines.filter((line) => line.startsWith('+') || line.startsWith('-'));
  if (effects.length > 0) return effects.join(', ');
  return lines[0] ?? null;
}
