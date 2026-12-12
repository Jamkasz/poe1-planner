import type { Ability, ClassDef, SubOption, Talent } from '../data/types';
import { DATA } from '../data';

// A druid form's ability is named after the form, as the wiki does it: "Druid Bear Terrifying
// Roar". The form is already the field above the list, so the display drops the prefix and keeps
// the form word: "Bear Terrifying Roar".
const FORM_PREFIX = /^Druid (Bear|Boar|Cat|Stag|Wolf) /;

/** The name a player sees for an ability. Only druid form abilities are renamed. */
export function displayName(ability: Ability): string {
  return ability.name.replace(FORM_PREFIX, '$1 ');
}

/**
 * The game's own words on each class sub-choice, with the wiki page they come from. These are
 * lore text, not data. A deity's symbol is a game asset; the lore avoids the words the wiki
 * renders as inline stat icons.
 */
export const SUB_DETAILS: Record<string, Record<string, { description: string; wiki: string }>> = {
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
  priest: {
    Berath: {
      description:
        'Berath is the god of death, doors, and the wheel of reincarnation itself. Portrayed as either a genderless deity or twinned male and female incarnation, Berath seldom speaks with their followers. Their priests are expected to be rational and unemotional, treating death with a dispassionate dignity.',
      wiki: 'https://pillarsofeternity.fandom.com/wiki/Berath',
    },
    Eothas: {
      description:
        'Eothas is the god of renewal and light. He is often represented as a young man holding a candle and wearing a crown of shining silver, or as his messengers, the Dawnstars.',
      wiki: 'https://pillarsofeternity.fandom.com/wiki/Eothas',
    },
    Magran: {
      description:
        'Magran is the goddess of war, fire and trials. Her followers, the Magranites, are known for their boldness and quick wits. Her priests commonly employ firearms, and her symbol is a flame in Aedyr and the flaming bomb in Dyrwood.',
      wiki: 'https://pillarsofeternity.fandom.com/wiki/Magran',
    },
    Skaen: {
      description:
        'Skaen, known also as the Quiet Slave, is the god of secret hatred, resentment, and violent rebellion. He is usually depicted as a small, bald man covered in lash scars whose ears and nose have been cut off.',
      wiki: 'https://pillarsofeternity.fandom.com/wiki/Skaen',
    },
    Wael: {
      description:
        'Wael is the patron of dreams, secrets, mysteries, and revelations. Wael has no determinate gender or consistent shape, but appears as "The Obscured", a constantly shifting swirl of eyes, and is heard speaking an endless number of languages.',
      wiki: 'https://pillarsofeternity.fandom.com/wiki/Wael',
    },
  },
  paladin: {
    'Bleak Walkers': {
      description:
        'The Bleak Walkers are an infamous paladin order. They consist of soldiers dedicated to conducting warfare mercilessly and with extreme brutality in order to bring a swift end to conflicts, so most nobles call on them only as a last resort.',
      wiki: 'https://pillarsofeternity.fandom.com/wiki/Bleak_Walkers',
    },
    'Darcozzi Paladini': {
      description:
        'The Darcozzi Paladini, the oldest known paladin order in the world, were founded as the guards of the Darcozzi Palace in Grand Vailia over 2000 years ago. They now serve as the protectors and ambassadors of the Darcozzi family and of Old Vailian culture.',
      wiki: 'https://pillarsofeternity.fandom.com/wiki/Darcozzi_Paladini',
    },
    'Goldpact Knights': {
      description:
        'The Goldpact Knights are an order of mercenary paladins who sell themselves for all sorts of defensive and offensive engagements. As their name suggests, they believe payment forms a binding contract.',
      wiki: 'https://pillarsofeternity.fandom.com/wiki/Goldpact_Knights',
    },
    'Kind Wayfarers': {
      description:
        "The Kind Wayfarers are the most widespread paladin order, guides and protectors for travelers, often people of limited means traveling in dangerous areas. They lack noble prestige but are widely respected by commoners for their generosity and compassion.",
      wiki: 'https://pillarsofeternity.fandom.com/wiki/Kind_Wayfarers',
    },
    'The Shieldbearers of St. Elcga': {
      description:
        'The Shieldbearers of St. Elcga are a paladin order of Aedyran warriors who emphasize honesty and diplomacy over cruelty and aggression, and are well known for their skill in negotiations.',
      wiki: 'https://pillarsofeternity.fandom.com/wiki/The_Shieldbearers_of_St._Elcga',
    },
  },
  ranger: {
    Antelope: {
      description:
        'Antelope companions bring naturally superior defenses, which leave them better able to shrug off both physical and mental attacks than the other animals of the wild.',
      wiki: 'https://pillarsofeternity.fandom.com/wiki/Antelope_Companion',
    },
    Bear: {
      description:
        'Bear companions have unusually high Damage Reduction, giving them superior protection from all forms of damage.',
      wiki: 'https://pillarsofeternity.fandom.com/wiki/Bear_Companion',
    },
    Boar: {
      description:
        'Boar companions inflict more damage when they are badly wounded, growing more dangerous as they drop below half of their Endurance.',
      wiki: 'https://pillarsofeternity.fandom.com/wiki/Boar_Companion',
    },
    Lion: {
      description:
        'Lion companions can Terrify enemies with a powerful roar, shaking the resolve of everyone around them. The wiki reuses the cat icon for this one.',
      wiki: 'https://pillarsofeternity.fandom.com/wiki/Lion_Companion',
    },
    Stag: {
      description:
        'Stag companions can activate a melee attack that does damage to all enemies in a small area around their main target.',
      wiki: 'https://pillarsofeternity.fandom.com/wiki/Stag_Companion',
    },
    Wolf: {
      description:
        'Wolf companions do high damage and can more easily avoid Disengagement Attacks.',
      wiki: 'https://pillarsofeternity.fandom.com/wiki/Wolf_Companion',
    },
  },
};

/** The order-only talents of a paladin order, as the choices that go with it. */
function orderTalents(klass: ClassDef, option: SubOption): Talent[] {
  if (klass.key !== 'paladin') return [];
  return DATA.talents.filter(
    (talent) => talent.subId === option.id && talent.classIds.includes(klass.id),
  );
}

/**
 * The detail lines for a class sub-choice: a spirit form lists the effects it grants, at the
 * level the level pages show them; a paladin order lists its two order-only talents.
 */
export function subLines(klass: ClassDef, option: SubOption): string[] {
  const granted: Ability[] = DATA.abilities.filter(
    (ability) => ability.classId === klass.id && ability.subId === option.id,
  );
  const lines = granted.map((ability) => {
    const effect = ability.effects[0] ?? '';
    return effect === '' ? displayName(ability) : `${displayName(ability)}: ${effect}`;
  });
  for (const talent of orderTalents(klass, option)) {
    const effect = talent.effects[0] ?? '';
    lines.push(effect === '' ? talent.name : `${talent.name}: ${effect}`);
  }
  if (lines.length === 0) return [];
  if (granted.length === 0) return [`Order talents: ${lines.join('; ')}`];
  const levels = [...new Set(granted.map((ability) => ability.learnLevel))].sort((a, b) => a - b);
  const where = levels.map((level) => `at level ${level}`).join(' and ');
  return [`Grants ${lines.join('; ')} ${where}`];
}
