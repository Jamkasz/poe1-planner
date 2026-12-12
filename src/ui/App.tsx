import { useReducer, useState } from 'react';
import { initialState, reducer } from '../rules/reducer';
import CharacterPanel from './CharacterPanel';
import DetailPanel from './DetailPanel';
import Footer from './Footer';
import Header from './Header';
import LevelPanel from './LevelPanel';

export type Inspectable = {
  icon: string;
  name: string;
  lines: string[];
  description: string;
  wiki: string | null;
};

function App() {
  const [state, dispatch] = useReducer(reducer, undefined, initialState);
  const [item, setItem] = useState<Inspectable | null>(null);

  return (
    <div className="app">
      <Header />
      <div className="cols">
        <CharacterPanel state={state} dispatch={dispatch} onInspect={setItem} />
        <LevelPanel state={state} dispatch={dispatch} onInspect={setItem} />
        <div className="col right">
          <DetailPanel item={item} />
        </div>
      </div>
      <Footer />
    </div>
  );
}

export default App;
