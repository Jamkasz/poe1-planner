import { useReducer, useState } from 'react';
import type { Ability, Talent } from '../data/types';
import { initialState, reducer } from '../rules/reducer';
import CharacterPanel from './CharacterPanel';
import DetailPanel from './DetailPanel';
import Footer from './Footer';
import Header from './Header';
import LevelPanel from './LevelPanel';
import { removedMessage } from './removedMessage';
import { displayName } from './spiritForm';
import Toast from './Toast';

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
        />
        <div className="col right">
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
