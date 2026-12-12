import { useCallback, useReducer, useState, useSyncExternalStore } from 'react';
import type { Ability, Talent } from '../data/types';
import { initialState, reducer } from '../rules/reducer';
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
  const phoneLayout = usePhoneLayout();

  return (
    <div className="app">
      <Header />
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
        message={removedMessage(state.removed)}
        tone="info"
        onDone={() => dispatch({ type: 'dismissRemoved' })}
      />
    </div>
  );
}

export default App;
