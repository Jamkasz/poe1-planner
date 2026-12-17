import { Fragment, useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import type { KeyboardEvent as ReactKeyboardEvent } from 'react';
import type { Inspectable, InspectSource } from './App';
import type { OnInspect } from './InfoPanel';
import Icon from './Icon';
import { rowEffect } from './rowEffect';

export type PopItem = {
  id: number;
  inspectable: Inspectable;
  /** Stable identity in the current data, so a replaced selection can clear stale lore. */
  entryId?: string;
};

export type PopGroup = {
  label?: string;
  items: PopItem[];
};

type PopListProps = {
  id: string;
  label: string;
  groups: PopGroup[];
  value: number | null;
  onPick: (id: number) => void;
  onHover: OnInspect;
  /** A row that would be picked can ask first, so the caller can show its own dialog. */
  needsConfirm?: (id: number) => boolean;
  onConfirmNeeded?: (id: number) => void;
  /** If given, the last row this field revealed is reported here; see CharacterPanel. */
  shownRow?: number | null;
  setShownRow?: (id: number | null) => void;
  /** Called after a row is revealed, so the caller can keep that row's entry on screen. */
  onShow?: (id: number, source: 'focus' | 'click') => void;
  onLoreLeave?: () => void;
};

const MAX_LIST_HEIGHT = 480;
const MIN_SPACE_BELOW = 160;
const LIST_GAP = 2;
const VIEWPORT_EDGE = 8;
const TYPEAHEAD_MS = 2000;

function isPrintable(event: ReactKeyboardEvent): boolean {
  return (
    event.key.length === 1 &&
    event.key !== ' ' &&
    !event.ctrlKey &&
    !event.metaKey &&
    !event.altKey
  );
}

function isPhoneWidth(): boolean {
  return (
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(max-width: 720px)').matches
  );
}

export default function PopList({ id, label, groups, value, onPick, onHover, onLoreLeave, needsConfirm, onConfirmNeeded, shownRow = null, setShownRow: setShownSubRow, onShow }: PopListProps) {
  const [open, setOpen] = useState(false);
  const [activeId, setActiveId] = useState<number | null>(null);
  // False when the list was opened on a row that is not the chosen one: the first press on that
  // same row then reveals its entry instead of picking it silently.
  const [currentCommitted, setCurrentCommitted] = useState(true);
  const [maxHeight, setMaxHeight] = useState<number | null>(null);
  const [above, setAbove] = useState(false);
  const wrapRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const listRef = useRef<HTMLUListElement>(null);
  const typeahead = useRef({ text: '', at: 0 });
  const intentionalKeys = useRef(false);
  const pointerSource = useRef<'click' | 'focus'>('click');
  const pointerClick = useRef(false);
  // A row only previewed by the mouse is not announced; keyboard and touch moves are.
  const [quietRow, setQuietRow] = useState(false);

  const items = groups.flatMap((group) => group.items);
  const selected = items.find((item) => item.id === value);
  const activeIndex = items.findIndex((item) => item.id === activeId);
  const active = activeIndex >= 0 ? items[activeIndex] : selected;
  const shown = items.find((item) => item.id === shownRow) ?? active;

  const activate = useCallback(
    (item: PopItem | undefined, source: InspectSource, pin = false) => {
      if (!item) return;
      setQuietRow(source === 'pointer');
      if (item.id !== activeId) {
        setActiveId(item.id);
        setShownSubRow?.(item.id);
      }
      const inspectId = item.entryId ?? `${label}:${item.id}`;
      onHover({ item: item.inspectable, kind: 'long', source, entryId: inspectId, pin: pin || source === 'click' });
    },
    [activeId, onHover, setShownSubRow, label],
  );

  const openAt = useCallback(
    (itemId: number, source: 'pointer' | 'focus' | 'click') => {
      const item = items.find((entry) => entry.id === itemId) ?? items[0];
      if (!item) return;
      activate(item, source, true);
      setOpen(true);
    },
    [activate, items],
  );

  const closeAndFocus = useCallback(() => {
    setOpen(false);
    triggerRef.current?.focus();
  }, []);

  const commit = useCallback(
    (item: PopItem | undefined) => {
      if (!item) return;
      if (onConfirmNeeded && needsConfirm?.(item.id)) {
        setOpen(false);
        onConfirmNeeded(item.id);
        return;
      }
      onPick(item.id);
      closeAndFocus();
    },
    [closeAndFocus, needsConfirm, onConfirmNeeded, onPick],
  );

  useEffect(() => {
    if (!open) return;
    const handlePointerDown = (event: PointerEvent) => {
      if (wrapRef.current && !wrapRef.current.contains(event.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener('pointerdown', handlePointerDown);
    return () => document.removeEventListener('pointerdown', handlePointerDown);
  }, [open]);

  useLayoutEffect(() => {
    if (!open) return;
    const update = () => {
      const rect = triggerRef.current?.getBoundingClientRect();
      if (!rect) return;
      const below = Math.max(0, window.innerHeight - rect.bottom - LIST_GAP - VIEWPORT_EDGE);
      const aboveSpace = Math.max(0, rect.top - LIST_GAP - VIEWPORT_EDGE);
      const useAbove = below < MIN_SPACE_BELOW && aboveSpace > below;
      setAbove(useAbove);
      setMaxHeight(Math.min(MAX_LIST_HEIGHT, useAbove ? aboveSpace : below));
    };
    update();
    window.addEventListener('resize', update);
    window.visualViewport?.addEventListener('resize', update);
    window.addEventListener('scroll', update, true);
    return () => {
      window.removeEventListener('resize', update);
      window.visualViewport?.removeEventListener('resize', update);
      window.removeEventListener('scroll', update, true);
    };
  }, [open]);

  useEffect(() => {
    if (!open || !listRef.current || activeId === null) return;
    const list = listRef.current;
    const row = document.getElementById(`${id}-option-${activeId}`);
    if (!row || !list.contains(row)) return;
    const inline = row.nextElementSibling as HTMLElement | null;
    const previewHeight = inline?.classList.contains('inline') ? inline.offsetHeight : 0;
    const top = row.offsetTop;
    const rowHeight = row.offsetHeight;
    const bottom = top + rowHeight + previewHeight;
    const viewTop = list.scrollTop;
    const viewBottom = viewTop + list.clientHeight;
    if (bottom - top > list.clientHeight) {
      // Row plus preview is taller than the sheet, so show the row and the preview start.
      if (top < viewTop || top + rowHeight > viewBottom) list.scrollTop = Math.max(0, top - 2);
    } else if (top < viewTop) list.scrollTop = top;
    else if (bottom > viewBottom) list.scrollTop = bottom - list.clientHeight;
  }, [open, activeId, id]);

  const typeAhead = (character: string) => {
    const now = Date.now();
    if (now - typeahead.current.at > TYPEAHEAD_MS) typeahead.current.text = '';
    typeahead.current.text += character.toLowerCase();
    typeahead.current.at = now;
    const match = items.findIndex((item) =>
      item.inspectable.name.toLowerCase().startsWith(typeahead.current.text),
    );
    if (match < 0) return;
    if (!open) setOpen(true);
    activate(items[match], 'focus', true);
  };

  const handleClosedKey = (event: ReactKeyboardEvent) => {
    if (items.length === 0) return;
    const current = Math.max(
      0,
      items.findIndex((item) => item.id === value),
    );
    let index: number | null = null;
    if (event.key === 'ArrowDown') index = Math.min(items.length - 1, current + 1);
    else if (event.key === 'ArrowUp') index = Math.max(0, current - 1);
    else if (event.key === 'Home') index = 0;
    else if (event.key === 'End') index = items.length - 1;

    if (index !== null) {
      event.preventDefault();
      openAt(items[index].id, 'focus');
    } else if (isPrintable(event)) {
      event.preventDefault();
      typeAhead(event.key);
    }
  };

  const move = (step: 1 | -1) => {
    if (items.length === 0) return;
    const current = activeIndex >= 0 ? activeIndex : Math.max(0, items.findIndex((item) => item.id === value));
    const next = Math.min(items.length - 1, Math.max(0, current + step));
    activate(items[next], 'focus', true);
  };

  const handleOpenKey = (event: ReactKeyboardEvent) => {
    if (event.key === 'Escape') {
      event.preventDefault();
      closeAndFocus();
      return;
    }
    if (event.key === 'Tab') {
      setOpen(false);
      return;
    }
    if (event.key === 'ArrowDown') {
      event.preventDefault();
      move(1);
      return;
    }
    if (event.key === 'ArrowUp') {
      event.preventDefault();
      move(-1);
      return;
    }
    if (event.key === 'Home') {
      event.preventDefault();
      activate(items[0], 'focus', true);
      return;
    }
    if (event.key === 'End') {
      event.preventDefault();
      activate(items[items.length - 1], 'focus', true);
      return;
    }
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      if (active) {
        // Same rule as a click: opening on a row that is not chosen reveals it first.
        if (active.id === value && !currentCommitted) {
          onHover({
            item: active.inspectable,
            kind: 'long',
            source: 'focus',
            entryId: active.entryId ?? `${label}:${active.id}`,
            pin: false,
          });
          onShow?.(active.id, 'click');
          return;
        }
        commit(active);
      }
      return;
    }
    if (isPrintable(event)) {
      event.preventDefault();
      typeAhead(event.key);
    }
  };

  return (
    <div
      className={open ? 'popwrap open' : 'popwrap'}
      ref={wrapRef}
      onKeyDown={(event) => {
        const intentional = ['ArrowDown', 'ArrowUp', 'Home', 'End', 'Enter', ' '].includes(event.key) || isPrintable(event);
        intentionalKeys.current = intentional;
        if (open) handleOpenKey(event);
        else handleClosedKey(event);
      }}
      onKeyUp={() => { intentionalKeys.current = false; }}
    >
      <button
        type="button"
        id={id}
        ref={triggerRef}
        className="pfield"
        role="combobox"
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={`${id}-list`}
        aria-describedby={`${id}-bonus`}
        aria-activedescendant={
          open && activeId !== null ? `${id}-option-${activeId}` : undefined
        }
        onPointerDown={(event) => { pointerSource.current = event.pointerType === 'touch' ? 'focus' : 'click'; }}
        onClick={(event) => {
          if (open) {
            setOpen(false);
            return;
          }
          const initial = items.find((item) => item.id === value) ?? items[0];
          if (initial) setActiveId(initial.id);
          // The list shows the row it starts on, and the details panel should keep that row.
          setShownSubRow?.(initial ? initial.id : null);
          if (initial) {
            onHover({
              item: initial.inspectable,
              kind: 'long',
              source: event.detail === 0 ? 'focus' : pointerSource.current,
              entryId: initial.entryId ?? `${label}:${initial.id}`,
              pin: false,
            });
          }
          setCurrentCommitted(initial !== undefined && initial.id === value);
          setOpen(true);
        }}
        onFocus={() => {
          if (!open && selected) {
            onHover({
              item: selected.inspectable,
              kind: 'long',
              source: 'focus',
              entryId: selected.entryId ?? `${label}:${selected.id}`,
              pin: false,
            });
          }
        }}
        // A closed field only shows its current entry, so pointing at it previews that entry.
        // Leaving the field restores the pin; moving between open rows does not.
        onPointerEnter={(event) => {
          if (event.pointerType === 'mouse' && !open && selected) {
            onHover({
              item: selected.inspectable,
              kind: 'long',
              source: 'pointer',
              entryId: selected.entryId ?? `${label}:${selected.id}`,
              pin: false,
            });
          }
        }}
        onMouseLeave={() => { if (!open) onLoreLeave?.(); }}
      >
        {selected ? (
          <>
            <span className="opt-ico" aria-hidden="true">
              <Icon file={selected.inspectable.icon} label={selected.inspectable.name} size={24} />
            </span>
            <span className="pfield-name">{selected.inspectable.name}</span>
          </>
        ) : (
          <span className="pfield-name">{label}</span>
        )}
        <span className="chev" aria-hidden="true" />
      </button>

      {open && shown && (
        <span key={shown.id} className="sr-only" role="status" aria-live="polite" aria-atomic="true">
          {quietRow ? '' : `${shown.inspectable.name}.${rowEffect(shown.inspectable.lines) !== null ? ` ${rowEffect(shown.inspectable.lines)}.` : ''}`}
        </span>
      )}

      {open && (
        <ul
          className={above ? 'pop above' : 'pop'}
          id={`${id}-list`}
          ref={listRef}
          role="listbox"
          aria-label={label}
          style={maxHeight !== null ? { maxHeight: `${maxHeight}px` } : undefined}
          onMouseLeave={() => { onLoreLeave?.(); }}
        >
          {groups.map((group, groupIndex) => {
            const rows = group.items.map((item) => {
                const effect = rowEffect(item.inspectable.lines);
                const current = value !== null && item.id === value;
                return (
                  <Fragment key={item.id}>
                    <li
                      id={`${id}-option-${item.id}`}
                      className={[
                        'opt',
                        current ? 'current' : '',
                        item.id === activeId ? 'active' : '',
                      ]
                        .filter(Boolean)
                        .join(' ')}
                      role="option"
                      aria-selected={current}
                      onPointerDown={(event) => { pointerSource.current = event.pointerType === 'touch' ? 'focus' : 'click'; }}
                      // On a phone a hover (the mouse event a tap sends first) must not open a preview: it would move the list.
                      onMouseEnter={() => { if (!pointerClick.current && !isPhoneWidth()) activate(item, 'pointer'); }}
                      onMouseDown={() => { pointerClick.current = true; setTimeout(() => { pointerClick.current = false; }, 0); }}
                      onClick={(event) => {
                        // A real pointer press pins the selected row even when its mouse source was synthesized late.
                        if (activeId === item.id && event.detail > 0) {
                          activate(item, 'click', true);
                          commit(item);
                          return;
                        }
                        // A tap inspects the row before committing, and pinning is explicit.
                        if (isPhoneWidth() && item.id !== activeId) {
                          activate(item, 'click', true);
                          onShow?.(item.id, 'click');
                          return;
                        }
                        // Pressing the row the list opened on shows its full entry without
                        // committing it, so a keyboard user can read the lore before choosing.
                        if (item.id === value && !currentCommitted) {
                          const source = event.detail === 0 ? 'focus' : pointerSource.current;
                          onHover({
                            item: item.inspectable,
                            kind: 'long',
                            source,
                            entryId: item.entryId ?? `${label}:${item.id}`,
                            pin: source === 'click',
                          });
                          onShow?.(item.id, source);
                          return;
                        }
                        commit(item);
                      }}
                    >
                      <span className="opt-ico" aria-hidden="true">
                        <Icon
                          file={item.inspectable.icon}
                          label={item.inspectable.name}
                          size={24}
                          picked={current}
                        />
                      </span>
                      <div>
                        <span className="nm">
                          {item.inspectable.name}
                          {current ? (
                            <>
                              {' '}
                              <span className="now">current</span>
                            </>
                          ) : null}
                        </span>
                        {effect !== null && <span className="fx2">{effect}</span>}
                      </div>
                    </li>
                    {/* Hidden from screen readers on purpose: the polite status above already
                        speaks this row's name and effect line. */}
                    {item.id === activeId && item.id !== value ? (
                      <li className="inline" role="presentation" aria-hidden="true">
                        <div className="phone-detail">
                          <div className="head">
                            <Icon
                              file={item.inspectable.icon}
                              label={item.inspectable.name}
                              size={24}
                            />
                            <strong>{item.inspectable.name}</strong>
                          </div>
                          {item.inspectable.description !== '' && (
                            <p className="desc">{item.inspectable.description}</p>
                          )}
                          {item.inspectable.lines.length > 0 && (
                            <ul>
                              {item.inspectable.lines.map((line, index) => (
                                <li key={index}>{line}</li>
                              ))}
                            </ul>
                          )}
                        </div>
                      </li>
                    ) : null}
                  </Fragment>
                );
            });
            return group.label ? (
              <li key={group.label} className="grpwrap" role="group" aria-label={group.label}>
                <div className="grp" aria-hidden="true">
                  {group.label}
                </div>
                <ul role="presentation">{rows}</ul>
              </li>
            ) : (
              <Fragment key={groupIndex}>{rows}</Fragment>
            );
          })}
        </ul>
      )}
    </div>
  );
}
