import { useState } from 'react';
import type { Dispatch, ReactNode } from 'react';
import { DATA } from '../data';
import type { Ability, Talent } from '../data/types';
import { availableAbilities, availablePhrases, availableTalents, grantedAtLevel } from '../rules/picks';
import { picksAt } from '../rules/progression';
import type { Action, State } from '../rules/reducer';
import {
  canLowerSkill,
  canRaiseSkill,
  skillPointsLeft,
  skillRank,
  skillTotal,
} from '../rules/skills';
import type { Inspectable, InspectSource } from './App';
import type { LoreRequest, OnInspect } from './InfoPanel';
import { movedLevels } from './movedMessage';
import PickList from './PickList';
import type { PickItem } from './PickList';
import { displayName } from './spiritForm';
import Stepper from './Stepper';
import SummaryPanel from './SummaryPanel';

type LevelPanelProps = {
  state: State;
  dispatch: Dispatch<Action>;
  onInspect: OnInspect;
  onLoreLeave?: () => void;
  onRefreshLore?: LoreRequest;
  abilityToInspectable: (ability: Ability) => Inspectable;
  talentToInspectable: (talent: Talent) => Inspectable;
  /** True when the summary cannot sit in the right column, so it belongs at the end of this panel. */
  summaryAtBottom?: boolean;
  /**
   * True only on the page that speaks for the active character. It alone draws the build's one
   * Notes box and the phone summary, so a second page can never write the same note.
   */
  ownsNotes?: boolean;
  /** Phone only: the single long-lore drawer follows this active block. */
  phoneDrawer?: ReactNode;
  onPickerOpenChange?: (open: boolean) => void;
};

function signed(value: number): string {
  return value > 0 ? `+${value}` : `${value}`;
}

function pluralize(noun: string): string {
  if (noun.endsWith('y')) return noun.slice(0, -1) + 'ies';
  return noun + 's';
}

export default function LevelPanel({
  state,
  dispatch,
  onInspect,
  abilityToInspectable,
  talentToInspectable,
  summaryAtBottom = false,
  ownsNotes = false,
  phoneDrawer,
  onPickerOpenChange,
}: LevelPanelProps) {
  const character = state.build.slots[state.build.active - 1];
  const [openPicker, setOpenPicker] = useState('');
  const setPicker = (id: string) => {
    setOpenPicker(id);
    onPickerOpenChange?.(id !== '');
  };
  if (!character) return null;

  // The build has one note. The caller marks the one page that speaks for the active character
  // with ownsNotes, so a page drawn for another slot, or a second copy of this one, owns neither
  // the Notes box nor the phone summary and can never write that value.
  const showNotes = ownsNotes;

  const level = state.level;
  const points = skillPointsLeft(character, level);
  const klass = DATA.classes.find((item) => item.id === character.classId);
  const classKey = klass?.key;
  const quota = classKey
    ? picksAt(classKey, level)
    : { abilities: 0, phrases: 0, talents: 0 };
  const entry = character.levels[level - 1];
  // A companion's level 1 picks are fixed: those lists read like Granted and take no buttons.
  const locked = character.kind === 'companion' && level === 1;

  const toItem = (ability: Ability): PickItem => ({
    id: ability.id,
    icon: ability.icon,
    name: displayName(ability),
    sub: ability.effects[0] ?? ability.activation,
    detail: abilityToInspectable(ability),
  });

  const grantedItems = grantedAtLevel(character, level).map(toItem);
  const abilityItems = availableAbilities(character, level).map(toItem);
  const phraseItems = availablePhrases(character, level).map(toItem);

  const talents = availableTalents(character, level);
  const talentGroups = new Map<string, PickItem[]>();
  for (const talent of talents) {
    const list = talentGroups.get(talent.group) ?? [];
    list.push({
      id: talent.id,
      icon: talent.icon,
      name: talent.name,
      sub: talent.effects[0] ?? '',
      detail: talentToInspectable(talent),
    });
    talentGroups.set(talent.group, list);
  }

  // Abilities and talents are numbered apart: ability 123 is Ectopsychic Echo and talent 123 is
  // Two-Handed Style, so the two lists never share one map under a bare id.
  const details = new Map<string, Inspectable>();
  const keyOf = (kind: 'ability' | 'talent', id: number) => `${kind}:${id}`;
  for (const item of [...grantedItems, ...abilityItems, ...phraseItems]) {
    details.set(keyOf('ability', item.id), item.detail);
  }
  for (const item of [...talentGroups.values()].flat()) {
    details.set(keyOf('talent', item.id), item.detail);
  }

  const inspect = (kind: 'ability' | 'talent') => (id: number | null, source: InspectSource) => {
    if (id === null) return;
    // A phone hover is only the mouse event before a tap; it must not move the layout.
    if (source === 'pointer' && typeof window.matchMedia === 'function' && window.matchMedia('(max-width: 720px)').matches) return;
    const detail = details.get(keyOf(kind, id));
    if (detail) onInspect({ item: detail, kind: 'long', source, entryId: keyOf(kind, id), pin: source === 'click' });
  };

  // The checker above asks the drawer to drop entries that are no longer available on this character.

  const abilityPicked = entry?.abilities.length ?? 0;
  const phrasePicked = entry?.phrases.length ?? 0;
  const talentPicked = entry?.talents.length ?? 0;


  const missingPicks = (value: number) => {
    const levelQuota = classKey
      ? picksAt(classKey, value)
      : { abilities: 0, phrases: 0, talents: 0 };
    const plan = character.levels[value - 1];
    const picked = (plan?.abilities.length ?? 0) + (plan?.phrases.length ?? 0) + (plan?.talents.length ?? 0);
    return picked < levelQuota.abilities + levelQuota.phrases + levelQuota.talents;
  };

  const movedAtLevel = (type: 'ability' | 'phrase' | 'talent'): number[] =>
    state.moved.filter((entry) => entry.type === type && entry.shownAt === level).map((entry) => entry.id);

  return (
    <div className="col">
      <section className="panel" aria-label="Levels">
        <h2>Level {level}</h2>
        {movedLevels(state.moved).includes(level) && (
          <p className="level-note">Picks on this level were rearranged when the link opened.</p>
        )}
        <div className="strip" role="group" aria-label="Choose a level">
          <button
            type="button"
            aria-label="Previous level"
            disabled={level <= 1}
            onClick={() => { setPicker(''); dispatch({ type: 'selectLevel', level: level - 1 }); }}
          >
            &lt;
          </button>
          {Array.from({ length: 16 }, (_, index) => index + 1).map((value) => (
            <button
              key={value}
              type="button"
              className={value === level ? 'on' : undefined}
              aria-pressed={value === level}
              onClick={() => { setPicker(''); dispatch({ type: 'selectLevel', level: value }); }}
            >
              {value}
              {missingPicks(value) && <span className="dot" aria-hidden="true" />}
            </button>
          ))}
          <button
            type="button"
            aria-label="Next level"
            disabled={level >= 16}
            onClick={() => { setPicker(''); dispatch({ type: 'selectLevel', level: level + 1 }); }}
          >
            &gt;
          </button>
        </div>

        {grantedItems.length > 0 && (
          <section className="picksec" aria-label="Granted at this level">
            <h3>Granted at this level</h3>
            <PickList
              items={grantedItems}
              pickedIds={[]}
              canPickMore={false}
              readOnly
              movedIds={movedAtLevel('ability')}
              onToggle={() => {}}
              onInspect={inspect('ability')}
            />
          </section>
        )}

        {(quota.abilities > 0 || abilityPicked > 0) && (
          <section className="picksec">
            <h3>
              {pluralize(klass?.pickNoun ?? 'Ability')} ({locked ? 0 : Math.max(0, quota.abilities - abilityPicked)}{' '}
              to pick)
            </h3>
            <PickList
              items={abilityItems}
              pickedIds={entry?.abilities ?? []}
              canPickMore={!locked && abilityPicked < quota.abilities}
              readOnly={locked}
              movedIds={movedAtLevel('ability')}
              onToggle={(id) => dispatch({ type: 'togglePick', pick: 'ability', id })}
              onInspect={inspect('ability')}
              onToggleOpenChange={(id, open) => setPicker(open ? `ability:${id}` : '')}
            />
          </section>
        )}

        {(quota.phrases > 0 || phrasePicked > 0) && (
          <section className="picksec">
            <h3>Phrases ({locked ? 0 : Math.max(0, quota.phrases - phrasePicked)} to pick)</h3>
            <PickList
              items={phraseItems}
              pickedIds={entry?.phrases ?? []}
              canPickMore={!locked && phrasePicked < quota.phrases}
              readOnly={locked}
              movedIds={movedAtLevel('phrase')}
              onToggle={(id) => dispatch({ type: 'togglePick', pick: 'phrase', id })}
              onInspect={inspect('ability')}
              onToggleOpenChange={(id, open) => setPicker(open ? `phrase:${id}` : '')}
            />
          </section>
        )}

        {quota.talents > 0 && (
          <section className="picksec">
            <h3>
              Talents ({locked ? 0 : Math.max(0, quota.talents - talentPicked)} to pick)
            </h3>
            {[...talentGroups.entries()].map(([group, list]) => (
              <div className="tgroupwrap" key={group}>
                <h4 className="tgroup">{group}</h4>
                <PickList
                  items={list}
                  pickedIds={entry?.talents ?? []}
                  canPickMore={!locked && talentPicked < quota.talents}
                  readOnly={locked}
                  movedIds={movedAtLevel('talent')}
                  onToggle={(id) => dispatch({ type: 'togglePick', pick: 'talent', id })}
                  onInspect={inspect('talent')}
                  onToggleOpenChange={(id, open) => setPicker(open ? `talent:${id}` : '')}
                />
              </div>
            ))}
          </section>
        )}

        <h3>
          Skills <em>points: {points}</em>
        </h3>
        {level === 1 && <p className="note">Skill points are gained from level 2.</p>}
        <div>
          {DATA.skills.map((skill) => {
            const rank = skillRank(character, skill.key, level);
            const total = skillTotal(character, skill.key, level);
            const bonus = total - rank;
            return (
              <div className="skill" key={skill.key}>
                <span>{skill.name}</span>
                {level === 1 ? (
                  <span />
                ) : (
                  <Stepper
                    value={rank}
                    onChange={(delta) => dispatch({ type: 'changeSkill', key: skill.key, delta })}
                    canDec={canLowerSkill(character, skill.key, level)}
                    canInc={canRaiseSkill(character, skill.key, level)}
                    label={skill.name}
                  />
                )}
                <span className="dim">{bonus !== 0 ? `(${signed(bonus)})` : ''}</span>
                <span className="tot">= {total}</span>
              </div>
            );
          })}
        </div>

        {openPicker === '' ? phoneDrawer : null}

        {showNotes && (
          <div className="notes">
            <label htmlFor="character-notes">Notes</label>
            <textarea
              id="character-notes"
              maxLength={500}
              value={state.build.notes}
              onChange={(event) => dispatch({ type: 'setNotes', notes: event.target.value })}
            />
            <span className="count">{state.build.notes.length}/500</span>
          </div>
        )}

        {/* Below 720 px the right column is hidden, so the summary moves here, after Notes. */}
        {showNotes && summaryAtBottom && (
          <div className="phone-summary">
            <SummaryPanel
              state={state}
              dispatch={dispatch}
              asSection
              onInspect={onInspect}
              abilityToInspectable={abilityToInspectable}
              talentToInspectable={talentToInspectable}
            />
          </div>
        )}
      </section>
    </div>
  );
}
