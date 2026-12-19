import { DATA } from '../data';
import type { AttrKey } from '../data/types';
import { attrTotal } from './attrs';
import type { Character } from './build';
import { gearEffectsForCharacter } from './gearEffects';

export interface Stats {
  endurance: number;
  health: number;
  accuracy: number;
  deflection: number;
  fortitude: number;
  reflex: number;
  will: number;
}

export function derivedStats(c: Character, level: number): Stats {
  const klass = DATA.classes.find((item) => item.id === c.classId);
  if (!klass) throw new Error('class not found: ' + c.classId);

  const gear = gearEffectsForCharacter(c);
  const d = (key: AttrKey): number => attrTotal(c, key) - 10;

  const enduranceRaw = klass.endurancePerLevel * (level + 2) * (1 + 0.05 * d('con'));
  const endurance = Math.round(enduranceRaw);
  const health = Math.round(enduranceRaw * klass.healthMult);
  const accuracy = klass.accuracy + 3 * (level - 1) + d('per');
  const deflection = klass.deflection + 3 * (level - 1) + d('res') + (gear.deflection?.value ?? 0);
  const fortitude = 20 + 3 * (level - 1) + 2 * d('mig') + 2 * d('con') + (gear.fortitude?.value ?? 0);
  const reflex = 20 + 3 * (level - 1) + 2 * d('dex') + 2 * d('per') + (gear.reflex?.value ?? 0);
  const will = 20 + 3 * (level - 1) + 2 * d('int') + 2 * d('res') + (gear.will?.value ?? 0);

  return { endurance, health, accuracy, deflection, fortitude, reflex, will };
}
