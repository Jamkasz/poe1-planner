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
import { ShortCard } from './InfoPanel';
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

function App() {
  const [shortItem, setShortItem] = useState<Inspectable | null>(null);
  const [shortAnchor, setShortAnchor] = useState<HTMLElement | null>(null);
  const [shortOpen, setShortOpen] = useState(false);
  const [shortSource, setShortSource] = useState<InspectSource>('pointer');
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
  const lastChange = useRef(0);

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
  // Switching between desktop and phone layouts replaces the rows, so an open card is dropped.
  // eslint-disable-next-line react-hooks/set-state-in-effect -- closing the card on a layout switch is the point of this effect
  useEffect(() => { closeShort(); }, [phoneLayout, closeShort]);
  // A long card closes shortly after the pointer leaves its row, unless a click made it sticky.
  useEffect(() => {
    if (!shortOpen || !shortLong || !shortAnchor) return;
    const anchor = shortAnchor;
    const leave = () => {
      if (shortStickyRef.current) return;
      // The browser's mouseleave on the old row comes after React already opened the next row's card: that card is not ours to close.
      if (lastShortAnchor.current !== anchor) return;
      shortHoverRow.current = false;
      scheduleCloseShort();
    };
    anchor.addEventListener('mouseleave', leave);
    return () => anchor.removeEventListener('mouseleave', leave);
  }, [shortOpen, shortLong, shortAnchor, scheduleCloseShort]);
  useEffect(() => {
    const note = (event: Event) => { if (event.target instanceof Element) lastTarget.current = event.target; };
    // React runs a row's enter handler from the mouseout of the old element, before the browser's mouseover: note where the pointer is going.
    const noteOut = (event: MouseEvent) => { if (event.relatedTarget instanceof Element) lastTarget.current = event.relatedTarget; };
    const events = ['pointerover', 'mouseover', 'focusin', 'pointerdown'] as const;
    for (const name of events) document.addEventListener(name, note, true);
    document.addEventListener('mouseout', noteOut, true);
    return () => { for (const name of events) document.removeEventListener(name, note, true); document.removeEventListener('mouseout', noteOut, true); };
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
      // A stat card is always short, even when it replaces a long card that was still open.
      shortLongRef.current = false;
      shortStickyRef.current = false;
      setShortLong(false);
      shortHoverRow.current = true;
      if (request.anchor) lastShortAnchor.current = request.anchor;
      shortIdRef.current = request.entryId;
      setShortItem(request.item);
      setShortAnchor(request.anchor ?? lastShortAnchor.current);
      setShortSource(request.source);
      setShortOpen(true);
      return;
    }
    // The gear picker sends an empty long request when it opens. Any card already shown sits behind
    // the dialog's top layer, so drop it rather than leave a card the player cannot see.
    if (request.item === null) { closeShort(); return; }
    const item = request.item;
    if (!item || !Array.isArray(item.lines)) return;
    // Long entries open the parchment card beside their row, not the drawer.
    const hit = lastTarget.current ? lastTarget.current.closest<HTMLElement>('[role="option"], [role="combobox"], li, button, [role="button"]') : null;
    if (!hit || !hit.isConnected) return;
    const inPicker = hit.closest('[role="listbox"], [role="dialog"], dialog') !== null;
    // Focus handed back to a field after a pick is not a request to read it.
    if (request.source === 'focus' && Date.now() - lastChange.current < 300) return;
    // A focus event that follows a click or hover on the very same row is a re-focus, not a new
    // request: keep the original source so the card keeps its click/hover behaviour.
    if (request.source === 'focus' && shortIdRef.current === request.entryId && (shortStickyRef.current || shortHoverRow.current)) return;
    if (inPicker && request.source === 'click') { closeShort(); return; }
    // A second tap on the open row closes its sticky card.
    if (request.source === 'click' && shortStickyRef.current && shortIdRef.current === request.entryId && lastShortAnchor.current === hit) { closeShort(); return; }
    // On phone a picker's own button never opens a card: the open list previews rows inline.
    if (phoneLayout && (request.source === 'pointer' || inPicker || hit.getAttribute('role') === 'combobox')) return;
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
  }, [clearShortTimer, scheduleCloseShort, closeShort, phoneLayout]);

  // Each panel reports the entries it owns; the open card closes when its entry is gone.
  const refreshLore = useCallback<LoreRequest>((entryId) => {
    if (!shortLongRef.current || shortIdRef.current === null) return;
    const open = shortIdRef.current;
    const own = entryId === null || (!entryId.startsWith('offer:') && (open.startsWith('gear:') ? entryId.startsWith('gear:') : /^(race|culture|class|background|sub):/.test(open) && !entryId.startsWith('gear:') && !entryId.startsWith('char:')));
    if (own && (entryId === null || !entryId.split('|').some((part) => part === open || open.endsWith(':' + part.slice(part.lastIndexOf(':') + 1))))) closeShort();
  }, [closeShort]);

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

  // One Escape owner: a visible card closes and returns focus to its row; with no card, Escape does nothing.
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Tab') {
        // The card sits at the end of the page, so Tab from its row skips the Wiki link. Send the
        // first Tab into the link when focus is on the card, or on a row the player clicked or
        // hovered. A card opened only by keyboard focus must keep normal row-to-row tabbing.
        if (!shortOpen || !shortLong) return;
        const card = document.querySelector<HTMLElement>('.info-card-long');
        const link = card?.querySelector<HTMLElement>('.info-card-wiki a');
        if (!card || !link) return;
        const active = document.activeElement;
        const anchor = lastShortAnchor.current;
        const fromRow = active === anchor && (shortStickyRef.current || shortSource === 'pointer');
        if (active === card || fromRow) {
          event.preventDefault();
          link.focus();
        }
        return;
      }
      if (event.key !== 'Escape') return;
      if (shortOpen) {
        const anchor = lastShortAnchor.current;
        const active = document.activeElement as HTMLElement | null;
        const focusInCard = !!active?.closest('.info-card');
        // A listbox/combobox owns Escape for its own options (close list, return to trigger).
        // But if focus moved into the card (e.g. Tab to the Wiki link), this handler must
        // return focus to the opening anchor instead of leaving it on a removed node (body).
        const ownedByList = !!(anchor?.isConnected && (anchor.closest('[role="listbox"]') || anchor.getAttribute('role') === 'combobox'));
        closeShort();
        if (anchor?.isConnected && (!ownedByList || focusInCard)) {
          // Mark the return as programmatic so the anchor's focus handler does not reopen the card.
          lastChange.current = Date.now();
          if (ownedByList && focusInCard) {
            const trigger = anchor.closest<HTMLElement>('.popwrap')?.querySelector<HTMLElement>('[role="combobox"]');
            (trigger ?? anchor).focus({ preventScroll: true });
          } else {
            anchor.focus({ preventScroll: true });
          }
          event.stopPropagation();
          event.preventDefault();
        }
        return;
      }
    };
    const onDown = (event: PointerEvent) => {
      if (!shortOpen) return;
      const target = event.target instanceof Element ? event.target : null;
      if (target?.closest('.info-card') || (lastShortAnchor.current && target && lastShortAnchor.current.contains(target))) return;
      closeShort();
    };
    // Capture so Escape is claimed before a dropdown/list handler moves focus to its trigger.
    document.addEventListener('keydown', onKey, true);
    document.addEventListener('pointerdown', onDown);
    return () => {
      document.removeEventListener('keydown', onKey, true);
      document.removeEventListener('pointerdown', onDown);
    };
  }, [shortOpen, shortLong, shortSource, closeShort]);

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
    closeShort();
    dispatch({ type: 'resetCharacter' });
  };
  const randomizeActive = () => {
    if (!activeCharacter) throw new Error('no character');
    const filled = randomize(activeCharacter, Math.random);
    closeShort();
    dispatch({ type: 'replaceCharacter', character: filled });
  };

  const changeState = useCallback<Dispatch<Action>>((action) => {
    lastChange.current = Date.now();
    if (action.type === 'setMode' || action.type === 'resetBuild' || action.type === 'load' || action.type === 'selectSlot') {
      closeShort();
    }
    dispatch(action);
  }, [closeShort]);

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
          <CharacterPanel state={state} dispatch={changeState} onInspect={inspect} onRefreshLore={refreshLore} onShortBlur={onShortBlur} onShortChanged={onShortChanged} />
        </div>
        <EquipTab
          state={state}
          dispatch={changeState}
          onInspect={inspect}
         
          onRefreshLore={refreshLore}
          abilityToInspectable={abilityInspectable}
          talentToInspectable={talentInspectable}
          summaryAtBottom={phoneLayout}
          onTabChange={closeShort}
        />
        {!phoneLayout && (
          <div className="col right">
            <SummaryPanel
              state={state}
              dispatch={changeState}
              onInspect={inspect}
             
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
          if (shortStickyRef.current) return;
          scheduleCloseShort();
        }}
        onBlur={onShortBlur}
      />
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
