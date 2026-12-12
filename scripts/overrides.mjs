/**
 * Applies scripts/overrides.json to the imported abilities and talents.
 *
 * Hand corrections are the only place form, deity and requirement links are written by hand, so
 * a name that does not match is a hard error: a typo must stop the run before any file is written,
 * never leave an ability without its form or a talent without its requirement.
 */

/** Every sub-choice option in the data, so `subName` can name a deity or companion too. */
function subOptionsOf(classes) {
  return classes.flatMap((klass) =>
    (klass.sub?.options ?? []).map((option) => ({ ...option, classId: klass.id })),
  );
}

const classOf = (record) => record.classId ?? record.classIds?.[0];

/**
 * A form or companion name can exist for two classes (Bear is both a druid form and a ranger
 * companion), so the record's own class wins. Priest deity talents carry no classId, and their
 * deity is the priest sub-choice, so the priest list is the fallback.
 */
function findSub(subOptions, classes, record, subName) {
  const classId = classOf(record);
  const own = subOptions.find((option) => option.classId === classId && option.name === subName);
  if (own) return own;
  if (classId === undefined) {
    const priest = classes.find((klass) => klass.key === 'priest');
    const deity = (priest?.sub?.options ?? []).find((option) => option.name === subName);
    return deity ? { ...deity, classId: priest.id } : undefined;
  }
  return undefined;
}

/**
 * Drops removed rows and merges every override into its record.
 * Returns the rows that survive; throws if any override name cannot be resolved.
 */
export function applyOverrides({ abilities, talents, overrides, classes }) {
  const keptAbilities = abilities.filter((entry) => !(overrides.removeAbilities ?? []).includes(entry.record.name));
  const keptTalents = talents.filter((entry) => !(overrides.removeTalents ?? []).includes(entry.record.name));

  const unresolved = [];
  for (const name of overrides.removeAbilities ?? []) {
    if (!abilities.some((entry) => entry.record.name === name)) unresolved.push(`removeAbilities "${name}"`);
  }
  for (const name of overrides.removeTalents ?? []) {
    if (!talents.some((entry) => entry.record.name === name)) unresolved.push(`removeTalents "${name}"`);
  }

  const abilityByName = new Map(keptAbilities.map((entry) => [entry.record.name, entry.record]));
  const talentByName = new Map(keptTalents.map((entry) => [entry.record.name, entry.record]));
  const subOptions = subOptionsOf(classes);

  for (const [kind, table] of [
    ['abilities', abilityByName],
    ['talents', talentByName],
  ]) {
    for (const [name, override] of Object.entries(overrides[kind] ?? {})) {
      const record = table.get(name);
      if (!record) {
        unresolved.push(`${kind} "${name}"`);
        continue;
      }
      for (const [key, value] of Object.entries(override)) {
        if (key === 'subName' || key.endsWith('Names')) continue;
        record[key] = value;
      }
      if (override.subName !== undefined) {
        const option = findSub(subOptions, classes, record, override.subName);
        if (option) {
          record.subId = option.id;
        } else {
          unresolved.push(`${kind} ${name} subName "${override.subName}"`);
        }
      }
      const resolve = (names, source, label) =>
        names
          .map((ref) => {
            const hit = source.get(ref);
            if (!hit) {
              unresolved.push(`${label} "${ref}"`);
              return null;
            }
            return hit.id;
          })
          .filter((id) => id !== null);
      if (override.requiresAbilityNames !== undefined) {
        record.requiresAbilityIds = resolve(override.requiresAbilityNames, abilityByName, `${kind} ${name} requiresAbilityNames`);
      }
      if (override.requiresTalentNames !== undefined) {
        record.requiresTalentIds = resolve(override.requiresTalentNames, talentByName, `${kind} ${name} requiresTalentNames`);
      }
      if (override.excludesTalentNames !== undefined) {
        record.excludesTalentIds = resolve(override.excludesTalentNames, talentByName, `${kind} ${name} excludesTalentNames`);
      }
    }
  }

  if (unresolved.length > 0) {
    throw new Error('overrides: unresolved names: ' + unresolved.join(', '));
  }
  return { keptAbilities, keptTalents };
}
