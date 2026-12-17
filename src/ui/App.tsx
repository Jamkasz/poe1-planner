import { useCallback, useEffect, useReducer, useRef, useState, useSyncExternalStore } from 'react';
import type { Ability, Talent } from '../data/types';
import { decodeBuild } from '../rules/codec';
import { reduceReload } from '../rules/picks';
import { randomize } from '../rules/random';
import { initialState, reducer } from '../rules/reducer';
import type { State } from '../rules/reducer';
import { loadSavedBuild, saveBuild } from '../rules/storage';
import CharacterPanel from './CharacterPanel';
import { LoreDrawer, ShortCard } from './InfoPanel';
import type { InspectRequest, OnInspect } from './InfoPanel';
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

const LORE_PLACEHOLDER = 'Select an entry to see its details.';

function App() {
  const [shortItem, setShortItem] = useState<Inspectable | null>(null);
  const [shortAnchor, setShortAnchor] = useState<HTMLElement | null>(null);
  const [shortOpen, setShortOpen] = useState(false);
  const [shortSource, setShortSource] = useState<InspectSource>('pointer');
  const [loreItem, setLoreItem] = useState<Inspectable | null>(null);
  const [lorePinned, setLorePinned] = useState<Inspectable | null>(null);
  const [loreAnnounce, setLoreAnnounce] = useState('');
  const [linkMessage, setLinkMessage] = useState<string | null>(null);
  const phoneLayout = usePhoneLayout();
  const shortTimer = useRef<number | null>(null);
  const shortHoverCard = useRef(false);
  const shortHoverRow = useRef(false);
  const lastShortAnchor = useRef<HTMLElement | null>(null);

  const clearShortTimer = () => {
    if (shortTimer.current !== null) {
      window.clearTimeout(shortTimer.current);
      shortTimer.current = null;
    }
  };
  const closeShort = useCallback(() => {
    clearShortTimer();
    shortHoverCard.current = false;
    shortHoverRow.current = false;
    setShortOpen(false);
    setShortItem(null);
    setShortAnchor(null);
  }, []);
  const scheduleCloseShort = useCallback(() => {
    clearShortTimer();
    shortTimer.current = window.setTimeout(() => {
      if (!shortHoverCard.current && !shortHoverRow.current) {
        closeShort();
      }
    }, 150);
  }, [closeShort]);

  const inspect = useCallback<OnInspect>((request: InspectRequest) => {
    if (request.kind === 'short') {
      if (request.item === null) {
        shortHoverRow.current = false;
        scheduleCloseShort();
        return;
      }
      clearShortTimer();
      shortHoverRow.current = true;
      lastShortAnchor.current = request.anchor ?? null;
      setShortItem(request.item);
      setShortAnchor(request.anchor ?? null);
      setShortSource(request.source);
      setShortOpen(true);
      return;
    }
    if (request.item === null) return;
    const shouldAnnounce = request.source !== 'pointer';
    setLoreAnnounce(shouldAnnounce ? `${request.item.name}. ${request.item.description || request.item.lines[0] || ''}` : '');
    setLoreItem(request.item);
    if (request.pin) {
      setLorePinned(request.item);
    }
  }, [scheduleCloseShort]);

  const restorePinnedLore = useCallback(() => {
    setLoreItem(lorePinned ?? null);
  }, [lorePinned]);

  // Preview-only pointer movement is cleared when the pointer leaves the entry;
  // tapping or keyboard focus pins it; Escape restores the pinned entry or the quiet placeholder.


  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      setLoreItem(lorePinned ?? null);
      setLoreAnnounce('');
    };
    window.addEventListener('keydown', onKey);
    document.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('keydown', onKey);
      document.removeEventListener('keydown', onKey);
    };
  }, [lorePinned]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      if (shortOpen) {
        const anchor = lastShortAnchor.current ?? shortAnchor;
        closeShort();
        anchor?.focus?.();
        return;
      }
      setLoreItem(lorePinned ?? null);
      setLoreAnnounce('');
    };
    const onDown = (e: PointerEvent) => {
      if (!shortOpen) return;
      const t = e.target as Node;
      if (t instanceof Element && (t.closest('.info-card') || t.closest('[data-stat], .attr'))) return;
      closeShort();
    };
    const onAnyClick = (e: MouseEvent) => {
      const t = e.target as Element | null;
      // A pointer click on a non-pinned element without a pin request should not lock the drawer forever.
      if (t && t.closest('.slot, .pfield, .pick, .opt')) return;
    };
    void onAnyClick;
    document.addEventListener('keydown', onKey);
    document.addEventListener('pointerdown', onDown);
    return () => {
      document.removeEventListener('keydown', onKey);
      document.removeEventListener('pointerdown', onDown);
    };
  }, [shortOpen, shortAnchor, lorePinned, closeShort]);

  const [opening] = useState(readStartup);
  const [state, dispatch] = useReducer(reducer, opening.state);
  const { fromLink: openedFromLink, hash: openingHash } = opening;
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

  const reset = () => dispatch({ type: 'resetCharacter' });
  const activeCharacter = state.build.slots[state.build.active - 1] ?? null;
  const randomizeActive = () => {
    if (!activeCharacter) throw new Error('no character');
    const filled = randomize(activeCharacter, Math.random);
    dispatch({ type: 'replaceCharacter', character: filled });
  };

  const loreVisible = loreItem;

  return (
    <div className="app">
      <Header
        build={state.build}
        onReset={reset}
        onMode={(mode) => dispatch({ type: 'setMode', mode })}
        onResetParty={() => dispatch({ type: 'resetBuild' })}
        canRandomize={activeCharacter !== null}
        onRandomize={randomizeActive}
        activeCharacter={activeCharacter ?? initialState().build.slots[0]!}
      />
      {state.build.mode === 'party' ? (
        <PartyBar state={state} dispatch={dispatch} />
      ) : (
        <CharacterSelect state={state} dispatch={dispatch} />
      )}
      <div className="cols">
        <div className="col left">
          <CharacterPanel state={state} dispatch={dispatch} onInspect={inspect} onLoreLeave={restorePinnedLore} />
          {phoneLayout && (
            <div className="phone-lore">
              <LoreDrawer item={loreVisible} placeholder={LORE_PLACEHOLDER} hideFrame live={loreAnnounce ? 'polite' : 'off'} />
            </div>
          )}
        </div>
        <EquipTab
          state={state}
          dispatch={dispatch}
          onInspect={inspect}
          onLoreLeave={restorePinnedLore}
          abilityToInspectable={abilityInspectable}
          talentToInspectable={talentInspectable}
          summaryAtBottom={phoneLayout}
        />
        <div className="col right">
          {!phoneLayout && (
            <SummaryPanel
              state={state}
              dispatch={dispatch}
              onInspect={inspect}
              onLoreLeave={restorePinnedLore}
              abilityToInspectable={abilityInspectable}
              talentToInspectable={talentInspectable}
            />
          )}
          {!phoneLayout && <LoreDrawer item={loreVisible} placeholder={LORE_PLACEHOLDER} live={loreAnnounce ? 'polite' : 'off'} />}
        </div>
      </div>
      <ShortCard
        item={shortItem}
        anchor={shortAnchor}
        open={shortOpen}
        source={shortSource}
        onCardEnter={() => {
          clearShortTimer();
          shortHoverCard.current = true;
        }}
        onCardLeave={() => {
          shortHoverCard.current = false;
          scheduleCloseShort();
        }}
        onClose={closeShort}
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
