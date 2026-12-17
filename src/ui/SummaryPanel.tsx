import { useEffect, useRef } from 'react';
import type { Dispatch } from 'react';
import { DATA, byId } from '../data';
import type { Ability, Race, Talent } from '../data/types';
import { SKILL_KEYS } from '../data/types';
import type { Character } from '../rules/build';
import { MAX_LEVEL } from '../rules/build';
import { grantedAtLevel } from '../rules/picks';
import type { Action, State } from '../rules/reducer';
import type { Inspectable, InspectSource } from './App';
import type { LoreRequest, OnInspect } from './InfoPanel';
import { SLOT_LABELS, itemToInspectable } from './gearView';
import { BODY_SLOTS, weaponSetCount } from '../rules/gear';
import type { Item } from '../data';
import { attributeBonusLines } from './attrLines';
import Icon from './Icon';
import { displayName } from './spiritForm';

type Props = {
  state: State;
  dispatch: Dispatch<Action>;
  /** Inside the level page on a phone, the heading is one of the panel's own h3 sections. */
  asSection?: boolean;
  /** Hovering a line shows its entry in the detail panel; null restores the placeholder. */
  onInspect: OnInspect;
  onLoreLeave?: () => void;
  onRefreshLore?: LoreRequest;
  abilityToInspectable: (ability: Ability) => Inspectable;
  talentToInspectable: (talent: Talent) => Inspectable;
};

/** One visible line of a row. A line that names an entry carries its icon and can be previewed. */type Line = {
  text: string;
  icon: string;
  detail: Inspectable | null;
  entryId?: string;
};

/**
 * The lines of one level's row: picks in class and phrase order, the level's granted abilities, the
 * race's passive on level 1, talents, then the skills raised there. Empty levels show "-".
 */
type DetailSources = {
  abilityToInspectable: Props['abilityToInspectable'];
  talentToInspectable: Props['talentToInspectable'];
};

function levelLines(character: Character, level: number, sources: DetailSources): Line[] {
  const entry = character.levels[level - 1];
  const klass = DATA.classes.find((item) => item.id === character.classId);
  const pickNoun = klass?.pickNoun ?? 'Ability';
  const lines: Line[] = [];

  const abilityLine = (ability: Ability, label: string) => {
    lines.push({
      text: `${label}: ${displayName(ability)}`,
      icon: ability.icon,
      detail: sources.abilityToInspectable(ability),
      entryId: `ability:${ability.id}`,
    });
  };

  for (const id of entry?.abilities ?? []) {
    const ability = byId(DATA.abilities, id);
    if (ability) abilityLine(ability, pickNoun);
  }
  for (const id of entry?.phrases ?? []) {
    const ability = byId(DATA.abilities, id);
    if (ability) abilityLine(ability, 'Phrase');
  }
  // The row follows the level page: what it lists under Granted is what the row lists here.
  for (const ability of grantedAtLevel(character, level)) abilityLine(ability, 'Granted');
  // The race belongs to the character from the start, so its passive is listed at level 1 only.
  // The race record carries no ability of its own to look up, so the line is previewed straight
  // from it: the ability's name and text, the race's attribute bonus, and no wiki page (the data
  // has none). The icon is the race emblem.
  const race: Race | undefined = byId(DATA.races, character.raceId);
  if (level === 1 && race && race.abilityName !== '') {
    lines.push({
      text: `Racial: ${race.abilityName}`,
      icon: race.icon,
      detail: {
        icon: race.icon,
        name: race.abilityName,
        lines: attributeBonusLines(race.attrBonus),
        description: race.abilityText,
        wiki: null,
      },
      entryId: `race:${race.id}`,
    });
  }
  for (const id of entry?.talents ?? []) {
    const talent = byId(DATA.talents, id);
    if (talent) {
      lines.push({
        text: `Talent: ${talent.name}`,
        icon: talent.icon,
        detail: sources.talentToInspectable(talent),
        entryId: `talent:${talent.id}`,
      });
    }
  }
  // A skill raised more than once at one level is one line with the rank added there. No icon.
  for (const key of SKILL_KEYS) {
    const rank = entry?.skills[key] ?? 0;
    if (rank > 0) {
      lines.push({
        text: `${DATA.skills.find((skill) => skill.key === key)?.name ?? key} +${rank}`,
        icon: '',
        detail: null,
      });
    }
  }

  return lines;
}

/**
 * All 16 levels, each a button that jumps to that level. It lives in the right column above the detail
 * panel above 720 px, and inside the level page below that, where the right column is hidden.
 */
export default function SummaryPanel({ state, dispatch, asSection = false, onInspect, onLoreLeave, onRefreshLore, ...props }: Props) {
  // A pointer entering a row's frame (its number, or the gap around its lines) lands on no entry. A
  // line sets this flag for the move it is part of, and the frame's clear then stays its hand: the
  // line's preview survives, whatever order the two handlers run in. A line with no entry (a skill,
  // the racial passive) sets no flag, so the clear stands. The hook sits above the early returns so
  // the component keeps the same hooks on every render.
  const lineOwnsEnter = useRef(false);
  const liveLeave = useRef(onLoreLeave);
  useEffect(() => {
    liveLeave.current = onLoreLeave;
  });
  // This is genuinely an unmount hook: a pin changing on another control must not run the old
  // leave handler and overwrite the entry the user has just clicked.
  useEffect(() => () => liveLeave.current?.(), []);

  const character = state.build.slots[state.build.active - 1];
  const allLines = character ? Array.from({ length: MAX_LEVEL }, (_, index) => levelLines(character, index + 1, props)) : [];
  const summaryOwner = character
    ? `char:${state.build.mode}:${state.build.active}:${character.kind}:${character.companionId ?? 'custom'}:${character.name}:${state.build.notes}`
    : '';
  const summaryIds = allLines.map((lines) => lines.map((line) => line.entryId ?? null).filter(Boolean)).flat().join('|');
  const loreCheck = useRef('');
  const summaryCheck = `${summaryOwner}|${summaryIds}`;
  useEffect(() => {
    if (loreCheck.current === summaryCheck) return;
    loreCheck.current = summaryCheck;
    onRefreshLore?.(summaryCheck);
  }, [summaryCheck, onRefreshLore]);
  const showLine = (detail: Inspectable, entryId: string, source: InspectSource = 'focus') => {
    if (asSection) return;
    lineOwnsEnter.current = true;
    onInspect({ item: detail, kind: 'long', source, entryId: `summary:${entryId}`, pin: source === 'click' });
  };

  if (!character) return null;
  // A page still holding an older character must not add a second summary to the screen.
  if (state.build.slots.findIndex((item) => item === character) !== state.build.active - 1) return null;

  const clearInRow = () => {
    if (lineOwnsEnter.current) {
      lineOwnsEnter.current = false;
      return;
    }
    liveLeave.current?.();
  };
  /** A pointer leaving the summary, by any route including a click elsewhere, clears it at once. */
  const clearNow = () => {
    lineOwnsEnter.current = false;
    liveLeave.current?.();
  };
  const rows = allLines.map((lines, index) => {
    const level = index + 1;
    // The name is spelled out. A CSS grid adds a phantom comma to the computed name of plain
    // text inside a button, so the visible text is hidden from a screen reader and the full
    // "Level 3, Spell: ..." name is given explicitly.
    const name = [`Level ${level}`, ...lines.map((line) => line.text)].join(', ');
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
          {/* The row's own frame and the gap between its lines are no entry. Deleting what a line
              shows first lets a line's own preview survive the same move: when the pointer enters a
              line, this handler fires on the way down, before the line's own handler replaces it. */}
          <span className="lines" aria-hidden="true">
            {lines.length === 0 ? (
              <span className="dim">-</span>
            ) : (
              lines.map((line, lineIndex) => (
                // The line is a plain span inside the button: hovering it previews its entry, and it
                // adds no focus stop. A line with no entry (a skill, the racial passive) previews nothing.
                <span
                  key={lineIndex}
                  className="ln"
                  onMouseOver={(event) => {
                    if (!asSection && line.detail && line.entryId) {
                      lineOwnsEnter.current = true;
                      onInspect({ item: line.detail, kind: 'long', source: 'pointer', entryId: `summary:${line.entryId}`, pin: false });
                    }
                    void event;
                  }}
                >
                  {line.icon !== '' && <Icon file={line.icon} label={line.text} size={24} />}
                  <span className="txt">{line.text}</span>
                </span>
              ))
            )}
          </span>
        </button>
      </li>
    );
  });

  const list = (
    // The gap between rows and the space below the list are no entry either. The summary itself
    // clears on every way out of it, not only on a pointer leaving, so a click elsewhere inside
    // the page also puts the detail box back to its placeholder.
    <ul className="sumlist" onMouseOver={clearInRow} onMouseLeave={clearNow}>
      {rows}
    </ul>
  );

  const gearBlock = character ? <EquipmentSummary character={character} onInspect={showLine} /> : null;

  if (asSection) {
    return (
      <section className="picksec" aria-label="Build summary" onMouseLeave={clearNow}>
        <h3>Build summary</h3>
        {list}
        {gearBlock}
      </section>
    );
  }

  return (
    <section className="panel" aria-label="Build summary" onMouseLeave={clearNow}>
      <h2>Build summary</h2>
      {list}
      {gearBlock}
    </section>
  );
}

/** What the character wears, one line per filled row: the worn slots, then each usable weapon set. */
function EquipmentSummary({ character, onInspect }: { character: Character; onInspect: (item: Inspectable, entryId: string, source: InspectSource) => void }) {
  const rows: { label: string; item: Item }[] = [];
  for (const slot of BODY_SLOTS) {
    const item = DATA.items.find((entry) => entry.id === character.gear.body[slot]);
    if (item) rows.push({ label: SLOT_LABELS[slot], item });
  }
  const sets = weaponSetCount(character);
  for (let index = 0; index < sets; index += 1) {
    const set = character.gear.sets[index];
    for (const hand of ['main', 'off'] as const) {
      const item = DATA.items.find((entry) => entry.id === (set?.[hand] ?? null));
      if (item) rows.push({ label: `${hand === 'main' ? 'Main hand' : 'Off hand'} ${index + 1}`, item });
    }
  }
  if (rows.length === 0) {
    return (
      <>
        <h3>Equipment</h3>
        <p className="sumgear dim">Nothing worn.</p>
      </>
    );
  }
  return (
    <>
      <h3>Equipment</h3>
      {rows.map((row) => (
        <div key={row.label} className="sumgear">
          <span className="gn">{row.label}</span>
          <button
            type="button"
            className="gv"
            onMouseEnter={() => onInspect(itemToInspectable(row.item), `summary:gear:${row.item.id}`, 'pointer')}
            onFocus={() => onInspect(itemToInspectable(row.item), `summary:gear:${row.item.id}`, 'focus')}
            onClick={() => onInspect(itemToInspectable(row.item), `summary:gear:${row.item.id}`, 'click')}
          >
            {row.item.name}
          </button>
        </div>
      ))}
    </>
  );
}
