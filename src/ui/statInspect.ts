import { DATA } from '../data';
import type { Attribute, AttrKey } from '../data/types';
import { attrBonus, attrEffectText, attrTotal } from '../rules/attrs';
import type { Character } from '../rules/build';
import { gearEffectsForCharacter } from '../rules/gearEffects';
import type { DefenseKey } from '../rules/gearEffects';
import { derivedStats } from '../rules/stats';
import type { Inspectable } from './App';

function signed(value: number): string {
  if (value > 0) return `+${value}`;
  if (value < 0) return `${value}`;
  return '+0';
}

function statDesc(name: string): string {
  switch (name) {
    case 'Endurance':
      return 'Fight stamina. Damage lowers Endurance and Health at the same time. If Endurance reaches 0, you are knocked out until the fight ends. Endurance comes back after combat, and healing restores it.';
    case 'Health':
      return 'Long-term vitality. Damage lowers Health and Endurance at the same time. If Health reaches 0, you are maimed (and can die if it happens again). Rest restores Health, and a few abilities restore a little without resting.';
    case 'Accuracy':
      return "How likely your attacks hit. Accuracy is compared with the target's defense.";
    case 'Deflection':
      return 'Defense against direct melee and ranged attacks. Higher Deflection makes those attacks miss or graze more often.';
    case 'Fortitude':
      return 'Defense against body attacks such as poison, disease and effects that weaken you. Higher Fortitude makes those attacks miss or graze more often.';
    case 'Reflex':
      return 'Defense against area attacks you can dodge, such as blasts or breath attacks. Higher Reflex makes those attacks miss or graze more often.';
    case 'Will':
      return 'Defense against mental attacks. Higher Will makes those attacks miss or graze more often.';
    default:
      return '';
  }
}

function attrMeaning(key: AttrKey): string {
  switch (key) {
    case 'mig': return 'Physical and spiritual strength.';
    case 'con': return 'Health and toughness.';
    case 'dex': return 'Speed, balance, and coordination.';
    case 'per': return 'Senses and awareness of detail.';
    case 'int': return 'Reasoning and tactical sense.';
    case 'res': return 'Willpower and inner drive.';
  }
}

export function attrInspectable(character: Character, key: AttrKey): Inspectable {
  const attr = DATA.attributes.find((a) => a.key === key) as Attribute;
  const base = character.attrs[key];
  const bonus = attrBonus(character, key);
  const gear = gearEffectsForCharacter(character)[key];
  const combinedBonus = bonus + (gear?.value ?? 0);
  const total = attrTotal(character, key);
  const bonusLine =
    combinedBonus === 0
      ? `Total ${total} (base ${base})`
      : `Total ${total} (base ${base}, bonus ${signed(combinedBonus)})`;
  const lines = [...attrEffectText(key, total), bonusLine];
  if (gear) {
    lines.push(`From ${gear.itemName}: ${signed(gear.value)} ${attr.name}`);
    for (const sup of gear.suppressed) {
      lines.push(`Suppressed: ${signed(sup.value)} ${attr.name} from ${sup.itemName} (higher bonus active)`);
    }
  }
  return {
    icon: '',
    name: attr.name,
    description: attrMeaning(key),
    lines,
    wiki: null,
  };
}

export function statInspectable(character: Character, level: number, label: string): Inspectable {
  const klass = DATA.classes.find((c) => c.id === character.classId);
  if (!klass) throw new Error('class not found: ' + character.classId);
  const stats = derivedStats(character, level);
  const total = (key: AttrKey) => attrTotal(character, key);
  const d = (key: AttrKey) => total(key) - 10;
  const value = stats[label.toLowerCase() as keyof typeof stats];
  const name = label;
  const lines: string[] = [`Current: ${value}`];
  const lvlBonus = 3 * (level - 1);
  switch (label) {
    case 'Endurance': {
      const pct = Math.round(0.05 * d('con') * 100);
      lines.push(`From class: ${klass.endurancePerLevel} per level x ${level + 2} (level ${level} + 2)`);
      lines.push(`From Constitution: ${signed(pct)}% (Constitution ${total('con')})`);
      break;
    }
    case 'Health':
      lines.push(`Based on Endurance x class health multiplier (${klass.healthMult})`);
      break;
    case 'Accuracy':
      lines.push(`From class: ${klass.accuracy}`);
      lines.push(`From level: +${lvlBonus}`);
      lines.push(`From Perception: ${signed(d('per'))} (Perception ${total('per')})`);
      break;
    case 'Deflection':
      lines.push(`From class: ${klass.deflection}`);
      lines.push(`From level: +${lvlBonus}`);
      lines.push(`From Resolve: ${signed(d('res'))} (Resolve ${total('res')})`);
      break;
    case 'Fortitude':
      lines.push('Base: 20');
      lines.push(`From level: +${lvlBonus}`);
      lines.push(`From Might: ${signed(2 * d('mig'))} (Might ${total('mig')})`);
      lines.push(`From Constitution: ${signed(2 * d('con'))} (Constitution ${total('con')})`);
      break;
    case 'Reflex':
      lines.push('Base: 20');
      lines.push(`From level: +${lvlBonus}`);
      lines.push(`From Dexterity: ${signed(2 * d('dex'))} (Dexterity ${total('dex')})`);
      lines.push(`From Perception: ${signed(2 * d('per'))} (Perception ${total('per')})`);
      break;
    case 'Will':
      lines.push('Base: 20');
      lines.push(`From level: +${lvlBonus}`);
      lines.push(`From Intellect: ${signed(2 * d('int'))} (Intellect ${total('int')})`);
      lines.push(`From Resolve: ${signed(2 * d('res'))} (Resolve ${total('res')})`);
      break;
  }
  const defenseKey = label.toLowerCase();
  if (
    defenseKey === 'deflection' ||
    defenseKey === 'fortitude' ||
    defenseKey === 'reflex' ||
    defenseKey === 'will'
  ) {
    const gear = gearEffectsForCharacter(character)[defenseKey as DefenseKey];
    if (gear) {
      lines.push(`From ${gear.itemName}: ${signed(gear.value)} ${label}`);
      for (const sup of gear.suppressed) {
        lines.push(`Suppressed: ${signed(sup.value)} ${label} from ${sup.itemName} (higher bonus active)`);
      }
    }
  }
  return { icon: '', name, description: statDesc(label), lines, wiki: null };
}
