import { useState } from 'react';
import type { Dispatch } from 'react';
import { DATA } from '../data';
import type { Character } from '../rules/build';
import type { Action, State } from '../rules/reducer';
import Icon from './Icon';

type BarProps = {
  state: State;
  dispatch: Dispatch<Action>;
};

/** The highest level 1 to 16 that holds any pick or skill point, or 1 when there is none. */
function furthestLevel(character: Character): number {
  let furthest = 1;
  character.levels.forEach((entry, index) => {
    const anySkill = Object.values(entry.skills).some((value) => value > 0);
    const anyPick = entry.abilities.length + entry.phrases.length + entry.talents.length > 0;
    if (anyPick || anySkill) furthest = Math.max(furthest, index + 1);
  });
  return furthest;
}

function classOf(character: Character) {
  return DATA.classes.find((item) => item.id === character.classId);
}

/**
 * A story companion's portrait, then its class icon if the file is missing, then the app's diamond.
 * A custom character starts at the class icon. Empty slots draw no portrait at all.
 */
function SlotPortrait({ character }: { character: Character }) {
  const [failed, setFailed] = useState(false);
  const companion =
    character.kind === 'companion' && character.companionId !== null
      ? DATA.companions.find((item) => item.id === character.companionId)
      : undefined;
  const portrait = companion?.portrait ?? '';
  const klass = classOf(character);

  if (portrait === '' || failed) {
    return <Icon key={portrait || character.name} file={klass?.icon ?? ''} label={character.name} size={40} />;
  }

  return (
    <span className="ico ico-40">
      <img
        loading="lazy"
        alt={character.name}
        src={'./icons/' + portrait}
        onError={() => setFailed(true)}
      />
    </span>
  );
}

function selectValue(character: Character | null): string {
  if (!character) return 'empty';
  if (character.kind === 'companion' && character.companionId !== null) return `c${character.companionId}`;
  return 'custom';
}

/** The companions another slot holds; the one in this slot stays offered. */
function takenElsewhere(slots: (Character | null)[], index: number): Set<number> {
  const taken = new Set<number>();
  slots.forEach((slot, position) => {
    if (position === index || !slot) return;
    if (slot.kind === 'companion' && slot.companionId !== null) taken.add(slot.companionId);
  });
  return taken;
}

/**
 * Party mode: six slots between the header and the columns. Slot 1 is the Watcher and has no select;
 * slots 2 to 6 hold Empty, a custom adventurer or one story companion each.
 */
export default function PartyBar({ state, dispatch }: BarProps) {
  const slots = state.build.slots;

  return (
    <section className="partybar" aria-label="Party">
      <ol className="pslots" aria-label="Party slots">
        {Array.from({ length: 6 }, (_, index) => index).map((index) => {
          const slot = index + 1;
          const character = slots[index] ?? null;
          const taken = takenElsewhere(slots, index);

          const card = character ? (
            (() => {
              const klass = classOf(character);
              const level = furthestLevel(character);
              const levelText = `Level ${level} ${klass?.name ?? ''}`.trim();
              return (
                <button
                  type="button"
                  className="pslot-card"
                  aria-label={`${character.name}, ${levelText}`}
                  aria-pressed={state.build.active === slot}
                  onClick={() => dispatch({ type: 'selectSlot', slot })}
                >
                  <SlotPortrait character={character} />
                  <span className="pname">{character.name}</span>
                  <span className="plevel">{levelText}</span>
                </button>
              );
            })()
          ) : (
            <div className="pslot-card is-empty">
              <span className="pname dim">Empty</span>
            </div>
          );

          return (
            <li className="pslot" data-slot={slot} key={slot}>
              {card}
              {slot === 1 ? (
                <span className="pwatcher">Watcher</span>
              ) : (
                <select
                  className="psel"
                  aria-label={`Slot ${slot} character`}
                  value={selectValue(character)}
                  onChange={(event) => {
                    const value = event.target.value;
                    if (value === 'empty') {
                      dispatch({ type: 'setSlot', slot, content: 'empty' });
                    } else if (value === 'custom') {
                      dispatch({ type: 'setSlot', slot, content: 'custom' });
                    } else {
                      dispatch({ type: 'setSlot', slot, content: { companionId: Number(value.slice(1)) } });
                    }
                  }}
                >
                  <option value="empty">Empty</option>
                  <option value="custom">Custom adventurer</option>
                  {DATA.companions
                    .filter((companion) => !taken.has(companion.id))
                    .map((companion) => (
                      <option key={companion.id} value={`c${companion.id}`}>
                        {companion.name}
                      </option>
                    ))}
                </select>
              )}
            </li>
          );
        })}
      </ol>
    </section>
  );
}

/**
 * Single mode: one select naming the character on the page. A companion already in a slot is shown
 * by selecting that slot; a new one takes slot 1, as the plan says.
 */
export function CharacterSelect({ state, dispatch }: BarProps) {
  const active = state.build.slots[state.build.active - 1] ?? null;
  const value =
    active?.kind === 'companion' && active.companionId !== null ? `c${active.companionId}` : 'watcher';

  const choose = (picked: string) => {
    if (picked === 'watcher') {
      const custom = state.build.slots.findIndex((slot) => slot?.kind === 'custom');
      if (custom >= 0) {
        dispatch({ type: 'selectSlot', slot: custom + 1 });
        return;
      }
      // Every custom character was replaced: make slot 1 the Watcher again.
      dispatch({ type: 'setSlot', slot: 1, content: 'custom' });
      dispatch({ type: 'selectSlot', slot: 1 });
      dispatch({ type: 'setName', name: 'Watcher' });
      return;
    }

    const companionId = Number(picked.slice(1));
    const held = state.build.slots.findIndex(
      (slot) => slot?.kind === 'companion' && slot.companionId === companionId,
    );
    if (held >= 0) {
      dispatch({ type: 'selectSlot', slot: held + 1 });
      return;
    }
    dispatch({ type: 'setSlot', slot: 1, content: { companionId } });
    dispatch({ type: 'selectSlot', slot: 1 });
  };

  return (
    <section className="partybar charselect">
      <label className="char-label" htmlFor="character-select">
        Character
      </label>
      <select
        id="character-select"
        className="charfield"
        value={value}
        onChange={(event) => choose(event.target.value)}
      >
        <option value="watcher">Watcher</option>
        {DATA.companions.map((companion) => (
          <option key={companion.id} value={`c${companion.id}`}>
            {companion.name}
          </option>
        ))}
      </select>
    </section>
  );
}
