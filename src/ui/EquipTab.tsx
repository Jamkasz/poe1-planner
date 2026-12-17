import { useRef, useState } from 'react';
import type { Dispatch } from 'react';
import type { ReactNode } from 'react';
import type { Ability, Talent } from '../data/types';
import type { Action, State } from '../rules/reducer';
import type { Inspectable } from './App';
import type { LoreRequest, OnInspect } from './InfoPanel';
import GearPanel from './GearPanel';
import LevelPanel from './LevelPanel';
import { weaponSetCount } from '../rules/gear';

export type EquipTabProps = {
  state: State;
  dispatch: Dispatch<Action>;
  onInspect: OnInspect;
  onLoreLeave?: () => void;
  onRefreshLore: LoreRequest;
  abilityToInspectable: (ability: Ability) => Inspectable;
  talentToInspectable: (talent: Talent) => Inspectable;
  summaryAtBottom: boolean;
  /** One phone drawer placed in flow after the active tab's panel. */
  phoneDrawer: (host: 'levels' | 'equipment') => ReactNode;
  onTabChange?: () => void;
  onPickerOpenChange?: (open: boolean) => void;
};

type Tab = 'levels' | 'equipment';

/**
 * The two-tab switch above the middle column. A tablist with arrow-key movement, as the app's other
 * grouped controls: only the open tab is in the Tab order, and the other is one arrow press away.
 */
export default function EquipTab({
  state,
  dispatch,
  onInspect,
  onLoreLeave,
  onRefreshLore,
  abilityToInspectable,
  talentToInspectable,
  summaryAtBottom,
  phoneDrawer,
  onTabChange,
  onPickerOpenChange,
}: EquipTabProps) {
  const [tab, setTabState] = useState<Tab>('levels');
  const setTab = (next: Tab) => {
    setTabState(next);
    onTabChange?.();
  };
  const levelsRef = useRef<HTMLButtonElement>(null);
  const equipmentRef = useRef<HTMLButtonElement>(null);
  const character = state.build.slots[state.build.active - 1] ?? null;
  const sets = character ? weaponSetCount(character) : 0;

  const move = (next: Tab) => {
    setTab(next);
    (next === 'levels' ? levelsRef : equipmentRef).current?.focus();
  };

  const onKey = (event: React.KeyboardEvent<HTMLButtonElement>, current: Tab) => {
    if (event.key === 'ArrowRight' || event.key === 'ArrowLeft' || event.key === 'Home' || event.key === 'End') {
      event.preventDefault();
      const next: Tab =
        event.key === 'Home' ? 'levels' : event.key === 'End' ? 'equipment' : current === 'levels' ? 'equipment' : 'levels';
      move(next);
    }
  };

  return (
    <div className="equipcol">
      <div className="lvltabs" role="tablist" aria-label="Levels and equipment">
        <button
          ref={levelsRef}
          type="button"
          role="tab"
          id="tab-levels"
          aria-selected={tab === 'levels'}
          aria-controls="levels"
          tabIndex={tab === 'levels' ? 0 : -1}
          onClick={() => setTab('levels')}
          onKeyDown={(event) => onKey(event, 'levels')}
        >
          Levels
        </button>
        <button
          ref={equipmentRef}
          type="button"
          role="tab"
          id="tab-equipment"
          aria-selected={tab === 'equipment'}
          aria-controls="equipment"
          tabIndex={tab === 'equipment' ? 0 : -1}
          onClick={() => setTab('equipment')}
          onKeyDown={(event) => onKey(event, 'equipment')}
        >
          Equipment <span className="badge">{sets} sets</span>
        </button>
      </div>
      {/* Only the open panel is built: the Levels panel's own root is a grid, which the hidden
          attribute cannot override, so unmounting is what really hides it. */}
      {tab === 'levels' ? (
        <div id="levels" role="tabpanel" aria-labelledby="tab-levels">
          <LevelPanel
            state={state}
            dispatch={dispatch}
            onInspect={onInspect}
            onLoreLeave={onLoreLeave}
            onRefreshLore={onRefreshLore}
            abilityToInspectable={abilityToInspectable}
            talentToInspectable={talentToInspectable}
            summaryAtBottom={summaryAtBottom}
            ownsNotes
            phoneDrawer={phoneDrawer('levels')}
            onPickerOpenChange={onPickerOpenChange}
          />
        </div>
      ) : null}
      {tab === 'equipment' ? (
        <div id="equipment" role="tabpanel" aria-labelledby="tab-equipment" tabIndex={0}>
          <GearPanel state={state} dispatch={dispatch} onInspect={onInspect} onLoreLeave={onLoreLeave} onRefreshLore={onRefreshLore} onPickerOpenChange={onPickerOpenChange} />
          {phoneDrawer('equipment')}
        </div>
      ) : null}
    </div>
  );
}
