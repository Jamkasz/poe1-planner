import type { Ability, ClassDef, SubOption } from '../data/types';
import { DATA } from '../data';

/**
 * The game's own description of each spirit form, copied from its wiki page. These are lore
 * lines, not data: they explain the flavour of the form and what it brings.
 */
export const SPIRIT_FORM_DETAILS: Record<
  string,
  Record<string, { description: string; wiki: string }>
> = {
  druid: {
    Bear: {
      description:
        "Draws upon the druid's natural connection to the bear, temporarily allowing him or her to assume that form. The bear spiritshift has a high Damage Reduction and can invoke a terrifying roar.",
      wiki: 'https://pillarsofeternity.fandom.com/wiki/Spiritshift_Bear',
    },
    Boar: {
      description:
        "Draws upon the druid's natural connection to the boar, temporarily allowing him or her to assume that form. The boar spiritshift regenerates lost Endurance and inflicts damage over time with its melee attacks.",
      wiki: 'https://pillarsofeternity.fandom.com/wiki/Spiritshift_Boar',
    },
    Cat: {
      description:
        "Draws upon the druid's natural connection to the cat, temporarily allowing him or her to assume that form. The cat spiritshift has a naturally fast attack and can burst into even faster attacks for short periods of time",
      wiki: 'https://pillarsofeternity.fandom.com/wiki/Spiritshift_Cat',
    },
    Stag: {
      description:
        "Draws upon the druid's natural connection to the stag, temporarily allowing him or her to assume that form. The stag spiritshift has higher defenses and can attack groups of enemies with its melee Carnage attack.",
      wiki: 'https://pillarsofeternity.fandom.com/wiki/Spiritshift_Stag',
    },
    Wolf: {
      description:
        "Draws upon the druid's natural connection to the wolf, temporarily allowing him or her to assume that form. The wolf spiritshift moves quickly and has an attack that can knock enemies Prone.",
      wiki: 'https://pillarsofeternity.fandom.com/wiki/Spiritshift_Wolf',
    },
  },
};

/**
 * The detail lines for a class sub-choice: a spirit form lists the effects it grants, at the
 * level the level pages show them.
 */
export function subLines(klass: ClassDef, option: SubOption): string[] {
  const granted: Ability[] = DATA.abilities.filter(
    (ability) => ability.classId === klass.id && ability.subId === option.id,
  );
  if (granted.length === 0) return [];
  const clean = (ability: Ability) => ability.name.replace(/^(Druid )?(Bear|Boar|Cat|Stag|Wolf) /, '');
  const lines = granted.map((ability) => {
    const effect = ability.effects[0] ?? '';
    return effect === '' ? clean(ability) : `${clean(ability)}: ${effect}`;
  });
  const levels = [...new Set(granted.map((ability) => ability.learnLevel))].sort((a, b) => a - b);
  const where = levels.map((level) => `at level ${level}`).join(' and ');
  return [`Grants ${lines.join('; ')} ${where}`];
}
