import { useCallback, useEffect, useReducer, useRef, useState, useSyncExternalStore } from 'react';
import type { Ability, Talent } from '../data/types';
import { decodeBuild } from '../rules/codec';
import { reduceReload } from '../rules/picks';
import { randomize } from '../rules/random';
import { initialState, reducer } from '../rules/reducer';
import type { State } from '../rules/reducer';
import { loadSavedBuild, saveBuild } from '../rules/storage';
import CharacterPanel from './CharacterPanel';
import DetailPanel from './DetailPanel';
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

export type OnInspect = (item: Inspectable | null, source?: InspectSource) => void;

/**
 * The first sheet. A link in the address opens as the empty one that is filled in a moment later,
 * so it is never saved over the player's own build; otherwise the player's own saved build is
 * there before the first paint.
 */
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
  const [item, setItem] = useState<Inspectable | null>(null);
  const [announceInspect, setAnnounceInspect] = useState(true);
  const inspect = useCallback((next: Inspectable | null, source: InspectSource = 'focus') => {
    // Set the mode before the content so pointer-only movement is not announced.
    setAnnounceInspect(source !== 'pointer');
    setItem(next);
  }, []);
  const [linkMessage, setLinkMessage] = useState<string | null>(null);
  const phoneLayout = usePhoneLayout();

  // Read once, before the first paint: React StrictMode runs this parser twice, and a second read
  // of the address (or of a build an effect has just saved) would open a different sheet.
  const [opening] = useState(readStartup);

  // A build in the address beats the autosave, and the autosave beats an empty sheet. A build from a
  // link is not saved and keeps its address until the player edits it.
  const [state, dispatch] = useReducer(reducer, opening.state);

  // A link is decoded off the main thread: it is compressed, so it takes a moment. Until it lands,
  // the sheet is the empty one and nothing is saved.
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
        // The empty build is already on screen; the message says why it is empty.
        setLinkMessage(error instanceof Error && error.message === 'newer version' ? NEWER_VERSION : BROKEN_LINK);
      },
    );
    return () => {
      cancelled = true;
    };
  }, [openedFromLink, openingHash]);

  // A build opened from a link waits for an edit; every other build is the player's own from the
  // first paint on, so it is saved straight away. The empty sheet a link opens with is only there
  // until the link lands, so it is never saved either: writing it would put a blank build in the
  // store over one the player already had. A first visit with nothing saved waits the same way.
  useEffect(() => {
    if (state.fromLink) return;
    if (openedFromLink && state.loadedWith === null) return;
    saveBuild(state.build);
  }, [openedFromLink, state.build, state.fromLink, state.loadedWith]);

  // With the first edit of a build from a link, the address goes back to the plain planner: the
  // sheet is the player's own now, and a reload must bring their autosaved version, not the link.
  // It waits for the link to land: until then nothing of the player's is saved, so a plain visit
  // that lost its link to a broken one loses nothing either.
  const hashCleared = useRef(false);
  useEffect(() => {
    if (!openedFromLink || state.loadedWith === null || state.fromLink || hashCleared.current) return;
    hashCleared.current = true;
    if (typeof location !== 'undefined' && location.hash.startsWith(LINK_PREFIX)) {
      history.replaceState(null, '', location.pathname + location.search);
    }
  }, [openedFromLink, state.loadedWith, state.fromLink]);

  const reset = () => dispatch({ type: 'resetCharacter' });

  // The character on the page: in party mode the pressed slot, in single mode the Watcher.
  const activeCharacter = state.build.slots[state.build.active - 1] ?? null;

  // A random fill of the character on the page, never the whole party. Throws only if there is
  // nobody on the page to fill, which the header turns into its own error line.
  const randomizeActive = () => {
    if (!activeCharacter) throw new Error('no character');
    const filled = randomize(activeCharacter, Math.random);
    dispatch({ type: 'replaceCharacter', character: filled });
  };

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
        <CharacterPanel state={state} dispatch={dispatch} onInspect={inspect} />
        <EquipTab
          state={state}
          dispatch={dispatch}
          onInspect={inspect}
          abilityToInspectable={abilityInspectable}
          talentToInspectable={talentInspectable}
          summaryAtBottom={phoneLayout}
        />
        <div className="col right">
          {/* Summary first, so a growing detail box below it never moves the rows under the pointer. */}
          {/* Above 720 px only: below that the same summary sits at the end of the level page. */}
          {!phoneLayout && (
            <SummaryPanel
              state={state}
              dispatch={dispatch}
              onInspect={inspect}
              abilityToInspectable={abilityInspectable}
              talentToInspectable={talentInspectable}
            />
          )}
          <DetailPanel item={item} announce={announceInspect} />
        </div>
      </div>
      <Footer />
      <Toast
        message={linkMessage ?? (state.noticeDone ? null : noticeMessage(state.removed, state.moved))}
        tone={linkMessage !== null ? 'error' : 'info'}
        // A link that could not be read is the only explanation of an empty sheet, so it waits.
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
