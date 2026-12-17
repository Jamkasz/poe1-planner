import { useEffect, useRef, useState } from 'react';
import type { Dispatch } from 'react';
import { DATA } from '../data';
import type { Item } from '../data';
import { BODY_SLOTS, weaponSetCount } from '../rules/gear';
import type { GearTarget } from '../rules/gear';
import type { Action, State } from '../rules/reducer';
import type { LoreRequest, OnInspect } from './InfoPanel';
import { SLOT_LABELS, iconFile, itemToInspectable } from './gearView';
import Icon from './Icon';
import ItemPicker from './ItemPicker';

export type GearPanelProps = {
  state: State;
  dispatch: Dispatch<Action>;
  onInspect: OnInspect;
  onLoreLeave?: () => void;
  onRefreshLore?: LoreRequest;
  onPickerOpenChange?: (open: boolean) => void;
};

/** Where a target sits, as a stable CSS selector, so focus can come back to it after the picker. */
function targetKey(target: GearTarget): string {
  return typeof target === 'object' ? `set${target.set}-${target.hand}` : target;
}

/** Why a slot cannot be filled, in the player's words; empty when it can. */
function reasonFor(character: State['build']['slots'][number], target: GearTarget): string {
  if (target === 'head') {
    const race = DATA.races.find((entry) => entry.id === character?.raceId);
    if (race?.group === 'Godlike') return 'A Godlike has no head slot on the game board.';
    return '';
  }
  if (typeof target === 'object' && target.hand === 'off' && character) {
    const main = character.gear.sets[target.set]?.main ?? null;
    const mainItem = DATA.items.find((item) => item.id === main);
    if (mainItem?.slot === 'weapon2h') return 'The main hand holds a two-handed weapon, so the off hand stays empty.';
  }
  return '';
}

/** One slot row: a 52 px icon, the slot name, the item's name and its first effect line. */
function SlotRow({
  label,
  item,
  target,
  reason,
  choosing,
  onOpen,
  onInspect,
  onLoreLeave,
}: {
  label: string;
  item: Item | undefined;
  target: GearTarget;
  reason: string;
  choosing: boolean;
  onOpen: (target: GearTarget) => void;
  onInspect: OnInspect;
  onLoreLeave?: () => void;
}) {
  const dim = reason !== '';
  const name = item ? item.name : 'Empty';
  const effect = item ? (item.effects[0] ?? '') : reason;
  const focus = (source: 'focus' | 'pointer' | 'click') => {
    if (!item) return;
    onInspect({ item: itemToInspectable(item), kind: 'long', source, entryId: `gear:${item.id}`, pin: source === 'click' });
  };
  const open = () => {
    if (dim) return;
    focus('click');
    onOpen(target);
  };

  return (
    <button
      type="button"
      className={'slot' + (dim ? ' is-off' : '') + (choosing ? ' is-target' : '')}
      data-slot={targetKey(target)}
      aria-label={`${label}, ${name}${dim ? ', ' + reason : ''}${choosing ? ', choosing' : ''}`}
      aria-disabled={dim ? true : undefined}
      aria-current={choosing ? true : undefined}
      onFocus={() => { if (!dim) focus('focus'); }}
      onMouseEnter={() => { if (!dim) focus('pointer'); }}
      onMouseLeave={() => { if (!dim) onLoreLeave?.(); }}
      onClick={open}
    >
      <span className={'ico' + (item ? ' has-art' : '')}>
        {item ? <Icon file={iconFile(item)} label="" size={52} /> : <span className="glyph" aria-hidden="true" />}
      </span>
      <span className="sname">{label}</span>
      <span className={'item' + (item ? '' : ' dim')}>{name}</span>
      <span className="effect">{effect}</span>
    </button>
  );
}

/**
 * The Equipment tab: the eight worn slots, then one row pair for every weapon set the character may
 * use. The item picker opens below the slots, the same place on every width.
 */
export default function GearPanel({ state, dispatch, onInspect, onLoreLeave, onRefreshLore, onPickerOpenChange }: GearPanelProps) {
  const character = state.build.slots[state.build.active - 1] ?? null;
  const [choosing, setChoosing] = useState<GearTarget | null>(null);
  const opener = useRef<string | null>(null);
  const activeOwner = `${state.build.mode}:${state.build.active}:${character?.kind ?? 'none'}:${character?.companionId ?? 'custom'}:${character?.name ?? ''}:${state.build.notes}`;
  const wornEntries = character
    ? JSON.stringify([character.gear.body, character.gear.sets.slice(0, weaponSetCount(character))])
    : '';

  // Names of what is worn now, so the drawer can keep a pinned item exactly while it is still worn.
  const wornNames = character
    ? [
        ...Object.values(character.gear.body),
        ...character.gear.sets.slice(0, weaponSetCount(character)).flatMap((set) => [set.main, set.off]),
      ]
        .map((id) => DATA.items.find((entry) => entry.id === id)?.name)
        .filter((name): name is string => typeof name === 'string')
        .join('|')
    : '';

  const lastWorn = useRef('');
  useEffect(() => {
    const next = `${activeOwner}|${wornEntries}|${wornNames}`;
    if (lastWorn.current === next) return;
    lastWorn.current = next;
    onRefreshLore?.(`gear:${next}`);
  }, [activeOwner, wornEntries, wornNames, onRefreshLore]);

  // Closing the picker puts focus back on the slot that opened it, looked up fresh because the
  // panel is rebuilt whenever the gear changes.
  useEffect(() => {
    if (choosing !== null || opener.current === null) return;
    const target = document.querySelector<HTMLElement>(`[data-slot="${opener.current}"]`);
    opener.current = null;
    if (target && target.isConnected) target.focus();
  }, [choosing]);

  if (!character) return <p>No character.</p>;

  const sets = weaponSetCount(character);
  const open = (target: GearTarget) => {
    opener.current = targetKey(target);
    setChoosing(target);
    onPickerOpenChange?.(true);
  };
  const closePicker = () => {
    setChoosing(null);
    onPickerOpenChange?.(false);
  };

  const choosingLabel =
    choosing === null
      ? ''
      : typeof choosing === 'object'
        ? choosing.hand === 'main'
          ? 'Main hand'
          : 'Off hand'
        : SLOT_LABELS[choosing];

  return (
    <div className="equipment">
      <h3>Worn</h3>
      <div className="slots">
        {BODY_SLOTS.map((slot) => {
          const item = DATA.items.find((entry) => entry.id === character.gear.body[slot]);
          return (
            <SlotRow
              key={slot}
              label={SLOT_LABELS[slot]}
              item={item}
              target={slot}
              reason={reasonFor(character, slot)}
              choosing={choosing === slot}
              onOpen={open}
              onInspect={onInspect}
              onLoreLeave={onLoreLeave}
            />
          );
        })}
      </div>

      {Array.from({ length: sets }, (_, index) => (
        <div key={index} className="setnav">
          <h3>Weapon set {index + 1}</h3>
          <SlotRow
            label="Main hand"
            item={DATA.items.find((entry) => entry.id === (character.gear.sets[index]?.main ?? null))}
            target={{ set: index, hand: 'main' }}
            reason=""
            choosing={typeof choosing === 'object' && choosing !== null && choosing.set === index && choosing.hand === 'main'}
            onOpen={open}
            onInspect={onInspect}
            onLoreLeave={onLoreLeave}
          />
          <SlotRow
            label="Off hand"
            item={DATA.items.find((entry) => entry.id === (character.gear.sets[index]?.off ?? null))}
            target={{ set: index, hand: 'off' }}
            reason={reasonFor(character, { set: index, hand: 'off' })}
            choosing={typeof choosing === 'object' && choosing !== null && choosing.set === index && choosing.hand === 'off'}
            onOpen={open}
            onInspect={onInspect}
            onLoreLeave={onLoreLeave}
          />
        </div>
      ))}

      {choosing !== null ? (
        <ItemPicker state={state} dispatch={dispatch} target={choosing} label={choosingLabel} onClose={closePicker} onInspect={onInspect} onLoreLeave={onLoreLeave} />
      ) : null}
    </div>
  );
}
