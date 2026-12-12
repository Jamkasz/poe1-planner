import { useCallback, useEffect, useReducer, useRef, useState, useSyncExternalStore } from 'react';
import type { Ability, Talent } from '../data/types';
import { decodeBuild } from '../rules/codec';
import { initialState, reducer } from '../rules/reducer';
import { loadSavedBuild, saveBuild } from '../rules/storage';
import CharacterPanel from './CharacterPanel';
import DetailPanel from './DetailPanel';
import Footer from './Footer';
import Header from './Header';
import LevelPanel from './LevelPanel';
import { removedMessage } from './removedMessage';
import { displayName } from './spiritForm';
import SummaryPanel from './SummaryPanel';
import Toast from './Toast';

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
  const [state, dispatch] = useReducer(reducer, undefined, initialState);
  const [item, setItem] = useState<Inspectable | null>(null);
  const [linkMessage, setLinkMessage] = useState<string | null>(null);
  const phoneLayout = usePhoneLayout();

  // The effect that reads the address must do one setState at most; the rest of the logic stays
  // here so a second run of it in development changes nothing.
  const startup = useRef({ done: false, fromLink: false });

  // One mount effect: a build in the address beats the autosave, and the autosave beats an empty
  // sheet. A build from a link is not saved until the player edits it (see the effect below).
  useEffect(() => {
    if (startup.current.done) return;
    startup.current.done = true;
    const hash = typeof location === 'undefined' ? '' : location.hash;
    if (!hash.startsWith(LINK_PREFIX)) {
      const saved = loadSavedBuild();
      if (saved) dispatch({ type: 'load', build: saved, fromLink: false });
      return;
    }

    startup.current.fromLink = true;
    let cancelled = false;
    void decodeBuild(hash.slice(LINK_PREFIX.length)).then(
      ({ build, removed }) => {
        if (cancelled) return;
        dispatch({ type: 'load', build, fromLink: true, removed });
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
  }, []);

  // Nothing is saved until a startup build has been loaded: the first paint is the empty sheet, and
  // writing it would replace the player's own build. A build opened from a link waits for an edit.
  useEffect(() => {
    if (state.loadedWith === null || state.fromLink) return;
    saveBuild(state.build);
  }, [state.loadedWith, state.build, state.fromLink]);

  // With the first edit of a build from a link, the address goes back to the plain planner: the
  // sheet is the player's own now, and a reload must bring their autosaved version, not the link.
  const hashCleared = useRef(false);
  useEffect(() => {
    if (!startup.current.fromLink || state.loadedWith === null || state.fromLink || hashCleared.current) return;
    hashCleared.current = true;
    if (typeof location !== 'undefined' && location.hash.startsWith(LINK_PREFIX)) {
      history.replaceState(null, '', location.pathname + location.search);
    }
  }, [state.loadedWith, state.fromLink]);

  const reset = () => dispatch({ type: 'resetCharacter' });

  return (
    <div className="app">
      <Header build={state.build} onReset={reset} />
      <div className="cols">
        <CharacterPanel state={state} dispatch={dispatch} onInspect={setItem} />
        <LevelPanel
          state={state}
          dispatch={dispatch}
          onInspect={setItem}
          abilityToInspectable={abilityInspectable}
          talentToInspectable={talentInspectable}
          summaryAtBottom={phoneLayout}
          ownsNotes
        />
        <div className="col right">
          {/* Summary first, so a growing detail box below it never moves the rows under the pointer. */}
          {/* Above 720 px only: below that the same summary sits at the end of the level page. */}
          {!phoneLayout && (
            <SummaryPanel
              state={state}
              dispatch={dispatch}
              onInspect={setItem}
              abilityToInspectable={abilityInspectable}
              talentToInspectable={talentInspectable}
            />
          )}
          <DetailPanel item={item} />
        </div>
      </div>
      <Footer />
      <Toast
        message={linkMessage ?? removedMessage(state.removed)}
        tone={linkMessage !== null ? 'error' : 'info'}
        onDone={() => {
          if (linkMessage !== null) setLinkMessage(null);
          else dispatch({ type: 'dismissRemoved' });
        }}
      />
    </div>
  );
}

export default App;
