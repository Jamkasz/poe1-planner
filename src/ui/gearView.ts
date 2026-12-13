import type { Item } from '../data';
import type { BodySlot } from '../rules/gear';
import type { Inspectable } from './App';

/** How a player reads each worn slot. */
export const SLOT_LABELS: Record<BodySlot, string> = {
  head: 'Head',
  neck: 'Neck',
  armor: 'Armor',
  hands: 'Hands',
  ring1: 'Ring 1',
  ring2: 'Ring 2',
  feet: 'Feet',
  waist: 'Waist',
};

/** The icon file the Icon component takes: the imported data stores a path under public/. */
export function iconFile(item: Item): string {
  return item.icon.replace(/^icons\//, '');
}

/** The detail box's view of one item: its type, then its effect lines, then where it is found. */
export function itemToInspectable(item: Item): Inspectable {
  return {
    icon: iconFile(item),
    name: item.name,
    lines: [item.type, ...item.effects],
    description: item.location ? 'Found: ' + item.location : '',
    wiki: item.wiki || null,
  };
}
