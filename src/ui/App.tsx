import { useCallback, useEffect, useReducer, useRef, useState, useSyncExternalStore } from 'react';
import type { Dispatch, FocusEvent as ReactFocusEvent } from 'react';
import type { Ability, Talent } from '../data/types';
import { decodeBuild } from '../rules/codec';
import { reduceReload } from '../rules/picks';
import { randomize } from '../rules/random';
import { initialState, reducer } from '../rules/reducer';
import type { Action, State } from '../rules/reducer';
import { loadSavedBuild, saveBuild } from '../rules/storage';
import CharacterPanel from './CharacterPanel';
import { LoreDrawer, ShortCard } from './InfoPanel';
import type { LoreRequest, OnInspect, OnShortChange } from './InfoPanel';
import EquipTab from './EquipTab';
import Footer from './Footer';
import Header from './Header';
import { noticeMessage } from './movedMessage';
import PartyBar, { CharacterSelect } from './PartyBar';
import { displayName } from './spiritForm';
import SummaryPanel from './SummaryPanel';
import Toast from './Toast';

/** Why the details panel is being updated: pointer moves should not be announced. */
export type InspectSource = 'pointer' | 'focus' | 'click';

/** The phone breakpoint in app.css: below it the right column is hidden and the summary moves down. */
const PHONE = '(max-width: 720px)';

/** The address part of a shared link: everything after it is the build. */
const LINK_PREFIX = '#b=';

const BROKEN_LINK = 'This link could not be read. Starting with an empty build.';
const NEWER_VERSION = 'This link was made with a newer version of the planner. Reload the page and try again.';

function phoneQuery(): MediaQueryList | null {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return null;
  return window.matchMedia(PHONE);
}

/** Watches the same breakpoint the stylesheet uses, so the summary is in exactly one place. */
function usePhoneLayout(): boolean {
  const subscribe = useCallback((onChange: () => void) => {
    const query = phoneQuery();
    if (!query) return () => {};
    query.addEventListener('change', onChange);
    return () => query.removeEventListener('change', onChange);
  }, []);
  const getSnapshot = () => phoneQuery()?.matches ?? false;

  return useSyncExternalStore(subscribe, getSnapshot, () => false);
}

export type Inspectable = {
  icon: string;
  name: string;
  lines: string[];
  description: string;
  wiki: string | null;
};

type Startup = { state: State; fromLink: boolean; hash: string };

function readStartup(): Startup {
  const hash = typeof location === 'undefined' ? '' : location.hash;
  if (hash.startsWith(LINK_PREFIX)) return { state: initialState(), fromLink: true, hash };
  const saved = loadSavedBuild();
  return {
    state: saved ? reducer(initialState(), { type: 'load', build: saved, fromLink: false }) : initialState(),
    fromLink: false,
    hash,
  };
}

function abilityInspectable(ability: Ability): Inspectable {
  return {
    icon: ability.icon,
    name: displayName(ability),
    lines: [ability.activation, ability.uses, ...ability.effects].filter(Boolean),
    description: ability.description,
    wiki: ability.wiki,
  };
}

function talentInspectable(talent: Talent): Inspectable {
  return {
    icon: talent.icon,
    name: talent.name,
    lines: [...talent.effects].filter(Boolean),
    description: talent.description,
    wiki: talent.wiki,
  };
}

// Which block each long entry came from; keyed by the entry object, so it never needs cleanup.
const loreScopes = new WeakMap<Inspectable, string>();

function loreScopeOf(entryId: string | undefined): string {
  if (!entryId) return 'offer';
  if (entryId.startsWith('gear:')) return 'gear';
  if (entryId.startsWith('summary:')) return 'summary';
  return /^(race|culture|class|background|sub):/.test(entryId) ? 'identity' : 'offer';
}

const LORE_PLACEHOLDER = 'Select an entry to see its details.';

function App() {
  const [shortItem, setShortItem] = useState<Inspectable | null>(null);
  const [shortAnchor, setShortAnchor] = useState<HTMLElement | null>(null);
  const [shortOpen, setShortOpen] = useState(false);
  const [shortSource, setShortSource] = useState<InspectSource>('pointer');
  const [loreState, setLoreState] = useState<{ visible: Inspectable | null; pinned: Inspectable | null }>({ visible: null, pinned: null });
  const pinnedRef = useRef<Inspectable | null>(null);
  const loreRef = useRef<Inspectable | null>(null);
  const loreItem = loreState.visible;
  const setLoreItem = useCallback((next: Inspectable | null) => {
    loreRef.current = next;
    setLoreState((prev) => ({ visible: next ?? null, pinned: prev.pinned ?? null }));
  }, []);
  const setLorePinned = useCallback((next: Inspectable | null) => {
    pinnedRef.current = next;
    setLoreState((prev) => ({ visible: prev.visible, pinned: next }));
  }, []);
  const [loreAnnounce, setLoreAnnounce] = useState('');
  const [pickerOpen, setPickerOpen] = useState(false);
  const [linkMessage, setLinkMessage] = useState<string | null>(null);
  const phoneLayout = usePhoneLayout();
  const shortTimer = useRef<number | null>(null);
  const shortHoverCard = useRef(false);
  const shortHoverRow = useRef(false);
  const lastShortAnchor = useRef<HTMLElement | null>(null);
  const shortIdRef = useRef<string | null>(null);
  const [shortLong, setShortLong] = useState(false);
  const shortLongRef = useRef(false);
  const shortStickyRef = useRef(false);
  const lastTarget = useRef<Element | null>(null);

  const clearShortTimer = useCallback(() => {
    if (shortTimer.current !== null) {
      window.clearTimeout(shortTimer.current);
      shortTimer.current = null;
    }
  }, []);
  const closeShort = useCallback(() => {
    clearShortTimer();
    shortHoverCard.current = false;
    shortHoverRow.current = false;
    lastShortAnchor.current = null;
    shortIdRef.current = null;
    shortLongRef.current = false;
    shortStickyRef.current = false;
    setShortLong(false);
    setShortOpen(false);
    setShortItem(null);
    setShortAnchor(null);
  }, [clearShortTimer]);
  const scheduleCloseShort = useCallback(() => {
    clearShortTimer();
    shortTimer.current = window.setTimeout(() => {
      if (!shortHoverCard.current && !shortHoverRow.current) closeShort();
    }, 150);
  }, [clearShortTimer, closeShort]);
  useEffect(() => () => clearShortTimer(), [clearShortTimer]);
  useEffect(() => {
    const note = (event: Event) => { if (event.target instanceof Element) lastTarget.current = event.target; };
    const events = ['pointerover', 'focusin', 'pointerdown'] as const;
    for (const name of events) document.addEventListener(name, note, true);
    return () => { for (const name of events) document.removeEventListener(name, note, true); };
  }, []);

  const [opening] = useState(readStartup);
  const [state, dispatch] = useReducer(reducer, opening.state);
  const { fromLink: openedFromLink, hash: openingHash } = opening;
  const activeCharacter = state.build.slots[state.build.active - 1] ?? null;

  const inspect = useCallback<OnInspect>((request) => {
    if (request.kind === 'short') {
      if (request.leaving) {
        shortHoverRow.current = false;
        scheduleCloseShort();
        return;
      }
      if (request.item === null) {
        scheduleCloseShort();
        return;
      }
      if (request.refresh) return;
      clearShortTimer();
      shortHoverRow.current = true;
      if (request.anchor) lastShortAnchor.current = request.anchor;
      shortIdRef.current = request.entryId;
      setShortItem(request.item);
      setShortAnchor(request.anchor ?? lastShortAnchor.current);
      setShortSource(request.source);
      setShortOpen(true);
      return;
    }
    if (request.item === null) {
      if (request.clear) {
        pinnedRef.current = null;
        setLorePinned(null);
        setLoreItem(null);
        setLoreAnnounce('');
      }
      return;
    }
    const item = request.item;
    if (!item || !Array.isArray(item.lines)) return;
    // Long entries open the parchment card beside their row, not the drawer.
    const hit = lastTarget.current ? lastTarget.current.closest<HTMLElement>('[role="option"], li, button, [role="button"]') : null;
    if (!hit || !hit.isConnected) return;
    const inPicker = hit.closest('[role="listbox"]') !== null;
    if (inPicker && request.source === 'click') { closeShort(); return; }
    if (phoneLayout && (request.source === 'pointer' || inPicker)) return;
    clearShortTimer();
    shortHoverRow.current = request.source === 'pointer';
    lastShortAnchor.current = hit;
    shortIdRef.current = request.entryId;
    shortLongRef.current = true;
    shortStickyRef.current = request.source === 'click' && !inPicker;
    setShortLong(true);
    setShortItem(item);
    setShortAnchor(hit);
    setShortSource(request.source);
    setShortOpen(true);
  }, [clearShortTimer, scheduleCloseShort, closeShort, phoneLayout, setLoreItem, setLorePinned]);

  const restorePinnedLore = useCallback(() => {
    if (loreRef.current !== null) setLoreItem(pinnedRef.current);
    if (shortLongRef.current && !shortStickyRef.current) {
      shortHoverRow.current = false;
      scheduleCloseShort();
    }
  }, [setLoreItem, scheduleCloseShort]);

  const refreshLore = useCallback<LoreRequest>((entryId) => {
    if (shortLongRef.current && shortIdRef.current !== null) {
      const open = shortIdRef.current;
      const own = entryId === null || (!entryId.startsWith('offer:') && (open.startsWith('gear:') ? entryId.startsWith('gear:') : /^(race|culture|class|background|sub):/.test(open) && !entryId.startsWith('gear:') && !entryId.startsWith('char:')));
      if (own && (entryId === null || !entryId.split('|').some((part) => part === open || open.endsWith(':' + part.slice(part.lastIndexOf(':') + 1))))) closeShort();
    }
    if (entryId === null) {
      pinnedRef.current = null;
      setLorePinned(null);
      setLoreItem(null);
      return;
    }
    if (entryId.startsWith('offer:')) return;
    // Each panel only judges the entries it owns, so a gear change never clears an identity pick.
    const scope = entryId.startsWith('gear:') ? 'gear' : entryId.startsWith('char:') ? 'summary' : 'identity';
    const present = entryId.split('|').map((part) => part.slice(part.lastIndexOf(':') + 1));
    const keep = (entry: Inspectable | null) => {
      if (entry === null) return true;
      if ((loreScopes.get(entry) ?? 'offer') !== scope) return true;
      return (scope === 'identity' || scope === 'gear') && present.includes(entry.name);
    };
    const current = loreRef.current;
    if (!keep(current)) setLoreItem(null);
    const pinned = pinnedRef.current;
    if (!keep(pinned)) {
      pinnedRef.current = null;
      setLorePinned(null);
    }
  }, [closeShort, setLoreItem, setLorePinned]);

  const onShortChanged = useCallback<OnShortChange>((entryId, item) => {
    if (entryId !== shortIdRef.current) return;
    setShortItem((current) => (current === null ? current : item));
  }, []);

  const onShortBlur = useCallback((event: ReactFocusEvent<HTMLElement>) => {
    const next = event.relatedTarget;
    const anchor = lastShortAnchor.current;
    if (next instanceof Node && (anchor?.contains(next) || event.currentTarget.contains(next))) return;
    closeShort();
  }, [closeShort]);

  // One Escape owner: a visible card wins, otherwise a preview returns to its pin or placeholder.
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      if (shortOpen) {
        const anchor = lastShortAnchor.current;
        closeShort();
        anchor?.focus?.({ preventScroll: true });
        return;
      }
      setLoreItem(pinnedRef.current);
      setLoreAnnounce('');
    };
    const onDown = (event: PointerEvent) => {
      if (!shortOpen) return;
      const target = event.target instanceof Element ? event.target : null;
      if (target?.closest('.info-card') || (lastShortAnchor.current && target && lastShortAnchor.current.contains(target))) return;
      closeShort();
    };
    document.addEventListener('keydown', onKey);
    document.addEventListener('pointerdown', onDown);
    return () => {
      document.removeEventListener('keydown', onKey);
      document.removeEventListener('pointerdown', onDown);
    };
  }, [shortOpen, closeShort, setLoreItem]);

  useEffect(() => {
    if (!openedFromLink) return;
    const hash = openingHash;
    if (!hash.startsWith(LINK_PREFIX)) return;
    let cancelled = false;
    void decodeBuild(hash.slice(LINK_PREFIX.length)).then(
      ({ build, removed, sent }) => {
        if (cancelled) return;
        dispatch({ type: 'load', build, fromLink: true, removed, moved: reduceReload(sent, build) });
      },
      (error: unknown) => {
        if (cancelled) return;
        setLinkMessage(error instanceof Error && error.message === 'newer version' ? NEWER_VERSION : BROKEN_LINK);
      },
    );
    return () => { cancelled = true; };
  }, [openedFromLink, openingHash]);

  useEffect(() => {
    if (state.fromLink) return;
    if (openedFromLink && state.loadedWith === null) return;
    saveBuild(state.build);
  }, [openedFromLink, state.build, state.fromLink, state.loadedWith]);

  const hashCleared = useRef(false);
  useEffect(() => {
    if (!openedFromLink || state.loadedWith === null || state.fromLink || hashCleared.current) return;
    hashCleared.current = true;
    if (typeof location !== 'undefined' && location.hash.startsWith(LINK_PREFIX)) {
      history.replaceState(null, '', location.pathname + location.search);
    }
  }, [openedFromLink, state.loadedWith, state.fromLink]);

  const reset = () => {
    pinnedRef.current = null;
    setLorePinned(null);
    setLoreItem(null);
    setLoreAnnounce('');
    closeShort();
    dispatch({ type: 'resetCharacter' });
  };
  const randomizeActive = () => {
    if (!activeCharacter) throw new Error('no character');
    const filled = randomize(activeCharacter, Math.random);
    pinnedRef.current = null;
    setLorePinned(null);
    setLoreItem(null);
    setLoreAnnounce('');
    closeShort();
    dispatch({ type: 'replaceCharacter', character: filled });
  };

  const changeState = useCallback<Dispatch<Action>>((action) => {
    if (action.type === 'setMode' || action.type === 'resetBuild' || action.type === 'load' || action.type === 'selectSlot') {
      pinnedRef.current = null;
      setLorePinned(null);
      setLoreItem(null);
      setLoreAnnounce('');
      setPickerOpen(false);
      closeShort();
    }
    dispatch(action);
  }, [closeShort, setLoreItem, setLorePinned]);

  const loreVisible = loreItem;
  // The one phone drawer sits under the block the entry came from: identity under Character,
  // gear under Equipment, abilities, talents and summary lines under Levels.
  const loreScope = loreVisible ? loreScopes.get(loreVisible) ?? 'offer' : 'identity';
  const loreHost: 'character' | 'levels' | 'equipment' =
    loreScope === 'identity' ? 'character' : loreScope === 'gear' ? 'equipment' : 'levels';
  const phoneDrawer = (host: 'character' | 'levels' | 'equipment') =>
    phoneLayout && host === loreHost ? (
      <div className="phone-lore" data-phone-drawer>
        <LoreDrawer item={loreVisible} placeholder={LORE_PLACEHOLDER} hideFrame live={loreAnnounce ? 'polite' : 'off'} hidden={pickerOpen && host !== 'character'} />
      </div>
    ) : null;
  // A tab switch drops an entry whose block is no longer on screen.
  const onTabChange = () => {
    setPickerOpen(false);
    if (loreHost !== 'character') {
      pinnedRef.current = null;
      setLorePinned(null);
      setLoreItem(null);
      setLoreAnnounce('');
    }
  };

  return (
    <div className="app">
      <Header
        build={state.build}
        onReset={reset}
        onMode={(mode) => changeState({ type: 'setMode', mode })}
        onResetParty={() => changeState({ type: 'resetBuild' })}
        canRandomize={activeCharacter !== null}
        onRandomize={randomizeActive}
        activeCharacter={activeCharacter ?? initialState().build.slots[0]!}
      />
      {state.build.mode === 'party' ? (
        <PartyBar state={state} dispatch={changeState} />
      ) : (
        <CharacterSelect state={state} dispatch={changeState} />
      )}
      <div className="cols">
        <div className="col left">
          <CharacterPanel state={state} dispatch={changeState} onInspect={inspect} onLoreLeave={restorePinnedLore} onRefreshLore={refreshLore} onShortBlur={onShortBlur} onShortChanged={onShortChanged} />
          {phoneDrawer('character')}
        </div>
        <EquipTab
          state={state}
          dispatch={changeState}
          onInspect={inspect}
          onLoreLeave={restorePinnedLore}
          onRefreshLore={refreshLore}
          abilityToInspectable={abilityInspectable}
          talentToInspectable={talentInspectable}
          summaryAtBottom={phoneLayout}
          phoneDrawer={phoneDrawer}
          onTabChange={onTabChange}
          onPickerOpenChange={setPickerOpen}
        />
        {!phoneLayout && (
          <div className="col right">
            <LoreDrawer item={loreVisible} placeholder={LORE_PLACEHOLDER} live={loreAnnounce ? 'polite' : 'off'} />
            <SummaryPanel
              state={state}
              dispatch={changeState}
              onInspect={inspect}
              onLoreLeave={restorePinnedLore}
              onRefreshLore={refreshLore}
              abilityToInspectable={abilityInspectable}
              talentToInspectable={talentInspectable}
            />
          </div>
        )}
      </div>
      <ShortCard
        item={shortItem}
        anchor={shortAnchor}
        open={shortOpen}
        source={shortSource}
        long={shortLong}
        onCardEnter={() => {
          clearShortTimer();
          shortHoverCard.current = true;
        }}
        onCardLeave={() => {
          shortHoverCard.current = false;
          scheduleCloseShort();
        }}
        onBlur={onShortBlur}
      />
      <div className="sr-only" aria-live="polite" aria-atomic="true">{loreAnnounce}</div>
      <Footer />
      <Toast
        message={linkMessage ?? (state.noticeDone ? null : noticeMessage(state.removed, state.moved))}
        tone={linkMessage !== null ? 'error' : 'info'}
        sticky={linkMessage !== null}
        onDone={() => {
          if (linkMessage !== null) setLinkMessage(null);
          else dispatch({ type: 'dismissRemoved' });
        }}
      />
    </div>
  );
}

export default App;
