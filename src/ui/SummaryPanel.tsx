import type { Dispatch } from 'react';
import { DATA, byId } from '../data';
import { SKILL_KEYS } from '../data/types';
import type { Character } from '../rules/build';
import { MAX_LEVEL } from '../rules/build';
import type { Action, State } from '../rules/reducer';
import { displayName } from './spiritForm';

type Props = {
  state: State;
  dispatch: Dispatch<Action>;
  /** Inside the level page on a phone, the heading is one of the panel's own h3 sections. */
  asSection?: boolean;
};

/** The lines of one level's row: picks in class, phrase, talent, skill order. Empty levels show "-". */
function levelLines(character: Character, level: number): string[] {
  const entry = character.levels[level - 1];
  const klass = DATA.classes.find((item) => item.id === character.classId);
  const pickNoun = klass?.pickNoun ?? 'Ability';
  const lines: string[] = [];

  for (const id of entry?.abilities ?? []) {
    const ability = byId(DATA.abilities, id);
    if (ability) lines.push(`${pickNoun}: ${displayName(ability)}`);
  }
  for (const id of entry?.phrases ?? []) {
    const ability = byId(DATA.abilities, id);
    if (ability) lines.push(`Phrase: ${displayName(ability)}`);
  }
  for (const id of entry?.talents ?? []) {
    const talent = byId(DATA.talents, id);
    if (talent) lines.push(`Talent: ${talent.name}`);
  }
  // A skill raised more than once at one level is one line with the rank added there.
  for (const key of SKILL_KEYS) {
    const rank = entry?.skills[key] ?? 0;
    if (rank > 0) lines.push(`${DATA.skills.find((skill) => skill.key === key)?.name ?? key} +${rank}`);
  }

  return lines;
}

/**
 * All 16 levels, each a button that jumps to that level. It lives in the right column above 720 px,
 * and inside the level page below that, where the right column is hidden.
 */
export default function SummaryPanel({ state, dispatch, asSection = false }: Props) {
  const character = state.build.slots[state.build.active];
  if (!character) return null;
  // A page still holding an older character must not add a second summary to the screen.
  if (state.build.slots.findIndex((item) => item === character) !== state.build.active) return null;

  const rows = Array.from({ length: MAX_LEVEL }, (_, index) => {
    const level = index + 1;
    const lines = levelLines(character, level);
    // The name is spelled out. A CSS grid adds a phantom comma to the computed name of plain
    // text inside a button, so the visible text is hidden from a screen reader and the full
    // "Level 3, Spell: ..." name is given explicitly.
    const name = [`Level ${level}`, ...lines].join(', ');
    return (
      <li key={level}>
        <button
          type="button"
          className="sumrow"
          aria-pressed={level === state.level}
          aria-label={name}
          onClick={() => {
            dispatch({ type: 'selectLevel', level });
            // On a phone the summary sits under the level page, so bring that page back into view.
            // The desktop copy is beside the page and must not move it. The row keeps focus.
            if (asSection) {
              document.querySelector<HTMLElement>('.panel[aria-label="Levels"]')?.scrollIntoView({ block: 'start' });
            }
          }}
        >
          <span className="num" aria-hidden="true">
            {level}
          </span>
          <span className="lines" aria-hidden="true">
            {lines.length === 0 ? (
              <span className="dim">-</span>
            ) : (
              lines.map((line) => <span key={line}>{line}</span>)
            )}
          </span>
        </button>
      </li>
    );
  });

  const list = <ul className="sumlist">{rows}</ul>;

  if (asSection) {
    return (
      <section className="picksec" aria-label="Build summary">
        <h3>Build summary</h3>
        {list}
      </section>
    );
  }

  return (
    <section className="panel" aria-label="Build summary">
      <h2>Build summary</h2>
      {list}
    </section>
  );
}
