import { useEffect, useMemo, useRef, useState } from 'react';
import type { Dispatch } from 'react';
import type { OnInspect } from './InfoPanel';
import type { Item } from '../data';
import { itemsFor } from '../rules/gear';
import type { GearTarget } from '../rules/gear';
import type { Action, State } from '../rules/reducer';
import { iconFile, itemEffectLines } from './gearView';
import Icon from './Icon';

export type PickerProps = {
  state: State;
  dispatch: Dispatch<Action>;
  target: GearTarget;
  /** The slot's name as the player reads it: "Head", "Main hand", ... */
  label: string;
  onClose: () => void;
  onInspect?: OnInspect;
};

/**
 * The list the player can choose from for one slot: the character's own items, filtered by the
 * search words (name or effect text, in any case) and by the "Unique only" tick. The order is the
 * data's, so the same slot lists the same items every time.
 */
function filterItems(items: Item[], query: string, uniqueOnly: boolean): Item[] {
  const words = query.toLowerCase().trim().split(/\s+/).filter(Boolean);
  return items.filter((item) => {
    if (uniqueOnly && !item.unique) return false;
    if (words.length === 0) return true;
    const haystack = (item.name + ' ' + item.effects.join(' ')).toLowerCase();
    return words.every((word) => haystack.includes(word));
  });
}

/**
 * A native dialog that lists what one slot may take. Opening it moves focus to the search box; Escape
 * and Close return it to the slot that opened it, which the parent puts back.
 */
export default function ItemPicker({ state, dispatch, target, label, onClose, onInspect }: PickerProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const searchRef = useRef<HTMLInputElement>(null);
  const [query, setQuery] = useState('');
  const [uniqueOnly, setUniqueOnly] = useState(false);
  const [activeId, setActiveId] = useState<number | null>(null);
  const character = state.build.slots[state.build.active - 1] ?? null;

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    // A card opened just before the picker was shown would sit behind the modal top layer, unseen.
    onInspect?.({ item: null, kind: 'long' });
    if (typeof dialog.showModal === 'function') {
      try {
        dialog.showModal();
      } catch {
        dialog.setAttribute('open', '');
      }
    } else {
      dialog.setAttribute('open', '');
    }
    searchRef.current?.focus();
  }, [onInspect]);

  const items = useMemo(() => {
    if (!character) return [];
    return filterItems(itemsFor(character, target), query, uniqueOnly);
  }, [character, target, query, uniqueOnly]);

  const choose = (itemId: number | null) => {
    dispatch({ type: 'setGear', target, itemId });
    onClose();
  };

  // An off hand behind a two-handed main has nothing to offer; the rule lives in `gear.ts`.
  const blocked =
    character !== null &&
    typeof target === 'object' &&
    target.hand === 'off' &&
    itemsFor(character, target).length === 0;

  return (
    <dialog
      ref={dialogRef}
      className="picker"
      aria-labelledby="picker-title"
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
    >
      <h2 id="picker-title">
        {label} <span>pick one</span>
      </h2>
      {blocked ? <p className="picker-reason">The main hand holds a two-handed weapon, so the off hand stays empty.</p> : null}
      <div className="picker">
        <div className="field">
          <label htmlFor="picker-search">Search</label>
          <input
            id="picker-search"
            ref={searchRef}
            type="search"
            placeholder="Name or effect"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            // A search box has its own Escape (clear the text). Here one press should cancel the
            // picker, the same as Escape anywhere else in the dialog.
            onKeyDown={(event) => {
              if (event.key === 'Escape') {
                event.preventDefault();
                onClose();
              }
            }}
          />
        </div>
        <label className="chk">
          <input type="checkbox" checked={uniqueOnly} onChange={(event) => setUniqueOnly(event.target.checked)} /> Unique only
        </label>
        <ul className="picker-list">
          {items.map((item) => {
            const displayEffects = itemEffectLines(item.effects);
            const insp = { icon: iconFile(item), name: item.name, lines: [item.type, ...displayEffects], description: item.location ? 'Found: ' + item.location : '', wiki: item.wiki || null };
            const entryId = `gear:${item.id}`;
            return (
            <li key={item.id} className="item">
              <button
                type="button"
                onMouseEnter={() => { setActiveId(item.id); onInspect?.({ item: insp, kind: 'long', source: 'pointer', entryId }); }}
                onFocus={() => { setActiveId(item.id); onInspect?.({ item: insp, kind: 'long', source: 'focus', entryId }); }}
                onClick={() => { onInspect?.({ item: insp, kind: 'long', source: 'click', entryId }); choose(item.id); }}
                aria-label={item.name + ', ' + item.type}
              >
                <span className="ico ico-24">
                  <Icon file={iconFile(item)} label="" size={24} />
                </span>
                <span className="txt">
                  <span className="nm">{item.name}</span> <span className="ty">{item.type}</span>
                  <span className="fx" title={item.effects[0] ?? ''}>{displayEffects[0] ?? ''}</span>
                </span>
              </button>
              {activeId === item.id ? (
                <div className="phone-detail">
                  {insp.description !== '' && <p className="desc">{insp.description}</p>}
                  <ul>{insp.lines.map((line, index) => <li key={index}>{line}</li>)}</ul>
                  {insp.wiki !== null && <a href={insp.wiki} target="_blank" rel="noreferrer">Wiki</a>}
                </div>
              ) : null}
            </li>
          ); })}
        
        </ul>
        {items.length === 0 ? <p className="picker-empty">No items match.</p> : null}
        <div className="foot">
          <button type="button" onClick={() => choose(null)}>
            Clear slot
          </button>
          <button type="button" onClick={onClose}>
            Close
          </button>
        </div>
      </div>
    </dialog>
  );
}
