import { DATA } from '../data';
import type { AttrKey } from '../data/types';

function signed(value: number): string {
  return value > 0 ? `+${value}` : `${value}`;
}

/** A race's or culture's attribute bonus as display lines, such as "+1 Might". */
export function attributeBonusLines(bonus: Partial<Record<AttrKey, number>>): string[] {
  return Object.entries(bonus).map(([key, value]) => {
    const attribute = DATA.attributes.find((item) => item.key === key);
    return `${signed(value ?? 0)} ${attribute?.name ?? key}`;
  });
}
