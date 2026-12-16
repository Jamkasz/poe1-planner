import { useCallback, useEffect, useRef, useState } from 'react';
import type { Dispatch } from 'react';
import { DATA } from '../data';
import type { Background, ClassDef, Culture, Race, SkillKey, SubOption } from '../data/types';
import { attrBonus, attrEffectText, attrPointsLeft, canChangeAttr } from '../rules/attrs';
import type { Action, State } from '../rules/reducer';
import { derivedStats } from '../rules/stats';
import type { Inspectable, OnInspect } from './App';
import { attrInspectable, statInspectable } from './statInspect';
import { attributeBonusLines } from './attrLines';
import ConfirmDialog from './ConfirmDialog';
import Icon from './Icon';
import PopList from './PopList';
import type { PopGroup } from './PopList';
import { SUB_DETAILS, subLines } from './spiritForm';
import Stepper from './Stepper';

type CharacterPanelProps = {
  state: State;
  dispatch: Dispatch<Action>;
  onInspect: OnInspect;
};

function signed(value: number): string {
  return value > 0 ? `+${value}` : `${value}`;
}

function skillLines(skillBonus: Partial<Record<SkillKey, number>>): string[] {
  return Object.entries(skillBonus).map(([key, value]) => {
    const skill = DATA.skills.find((item) => item.key === key);
    return `${signed(value ?? 0)} ${skill?.name ?? key}`;
  });
}

function raceInspectable(race: Race): Inspectable {
  return {
    icon: race.icon,
    name: race.name,
    lines: [race.abilityName, ...attributeBonusLines(race.attrBonus)],
    description: race.abilityText,
    wiki: null,
  };
}

function classInspectable(klass: ClassDef): Inspectable {
  return {
    icon: klass.icon,
    name: klass.name,
    lines: [
      `Endurance per level: ${klass.endurancePerLevel}`,
      `Health multiplier: ${klass.healthMult}`,
      `Accuracy: ${klass.accuracy}`,
      `Deflection: ${klass.deflection}`,
      ...skillLines(klass.skillBonus),
    ],
    description: klass.description,
    wiki: null,
  };
}

function cultureInspectable(culture: Culture): Inspectable {
  return {
    icon: culture.icon,
    name: culture.name,
    lines: attributeBonusLines(culture.attrBonus),
    description: culture.description,
    wiki: null,
  };
}

function backgroundInspectable(background: Background): Inspectable {
  return {
    icon: background.icon,
    name: background.name,
    lines: skillLines(background.skillBonus),
    description: background.description,
    wiki: null,
  };
}

export default function CharacterPanel({ state, dispatch, onInspect }: CharacterPanelProps) {
  const [inspected, setInspected] = useState<Inspectable | null>(null);
  const inspectSource = useRef<'pointer' | 'focus' | 'click' | 'other'>('focus');
  const inspectSig = useRef('');
  const [inspectedKey, setInspectedKey] = useState<
    | { kind: 'attr'; key: import('../data/types').AttrKey }
    | { kind: 'stat'; label: string }
    | { kind: 'other' }
    | null
  >(null);
  const [pendingClassId, setPendingClassId] = useState<number | null>(null);


  // The sub-choice row the picker last showed; its entry stays on screen after the list closes.
  const [shownSubRow, setShownSubRow] = useState<number | null>(null);
  // The class that row belongs to, so a class change cannot reuse an id from the last class.
  const [rememberedSubClass, setRememberedSubClass] = useState<number | undefined>(undefined);
  const rememberSubRow = useCallback(
    (id: number | null) => {
      setShownSubRow(id);
      setRememberedSubClass(state.build.slots[state.build.active - 1]?.classId);
    },
    [state.build],
  );
  const character = state.build.slots[state.build.active - 1];

  const inspect = useCallback(
    (item: Inspectable) => {
      setInspected(item);
      setInspectedKey({ kind: 'other' });
      onInspect(item, 'focus');
    },
    [onInspect],
  );

  const race = DATA.races.find((item) => item.id === character?.raceId);
  const culture = DATA.cultures.find((item) => item.id === character?.cultureId);
  const background = DATA.backgrounds.find((item) => item.id === character?.backgroundId);
  const klass = DATA.classes.find((item) => item.id === character?.classId);

  const previousSelection = useRef<string | null>(null);

  useEffect(() => {
    const key = [race?.id, culture?.id, background?.id, klass?.id].join('|');
    const previousKey = previousSelection.current;
    if (previousKey === key) return;
    previousSelection.current = key;
    if (previousKey === null) return;

    const previous = previousKey.split('|').map(Number);
    if (race && previous[0] !== race.id) inspect(raceInspectable(race));
    else if (culture && previous[1] !== culture.id) inspect(cultureInspectable(culture));
    else if (background && previous[2] !== background.id) inspect(backgroundInspectable(background));
    else if (klass && previous[3] !== klass.id) inspect(classInspectable(klass));
  }, [race, culture, background, klass, inspect]);

  // A new class has its own sub-choices, so any row remembered from the last class is dropped.
  const shownSub =
    klass && klass.id === rememberedSubClass
      ? klass.sub?.options.find((option) => option.id === shownSubRow)
      : undefined;

  const inspectedKind = inspectedKey?.kind ?? null;
  const inspectedAttrKey = inspectedKey?.kind === 'attr' ? inspectedKey.key : null;
  const inspectedStatLabel = inspectedKey?.kind === 'stat' ? inspectedKey.label : null;
  useEffect(() => {
    if (!character || (inspectedKind !== 'attr' && inspectedKind !== 'stat')) return;
    const next =
      inspectedKind === 'attr' && inspectedAttrKey !== null
        ? attrInspectable(character, inspectedAttrKey)
        : inspectedKind === 'stat' && inspectedStatLabel !== null
          ? statInspectable(character, state.level, inspectedStatLabel)
          : null;
    if (!next) return;
    const sig = JSON.stringify([inspectedKind, inspectedAttrKey, inspectedStatLabel, next.name, next.lines, next.description]);
    if (sig === inspectSig.current) return;
    inspectSig.current = sig;
    onInspect(next, inspectSource.current === 'pointer' ? 'pointer' : inspectSource.current === 'click' ? 'click' : 'focus');
  }, [character, state.level, inspectedKind, inspectedAttrKey, inspectedStatLabel, onInspect]);
  if (!character) return null;

  const isCompanion = character.kind === 'companion';

  const hasAnyPick = character.levels.some(
    (entry) => entry.abilities.length + entry.phrases.length + entry.talents.length > 0,
  );

  const raceGroups = new Map<string, Race[]>();
  for (const item of DATA.races) {
    if (!item.playable) continue;
    const list = raceGroups.get(item.group) ?? [];
    list.push(item);
    raceGroups.set(item.group, list);
  }

  const racePopGroups: PopGroup[] = [...raceGroups.entries()].map(([groupLabel, list]) => ({
    label: groupLabel,
    items: list.map((item) => ({ id: item.id, inspectable: raceInspectable(item) })),
  }));

  const culturePopGroups: PopGroup[] = [
    {
      items: DATA.cultures
        .filter((item) => item.playable)
        .map((item) => ({ id: item.id, inspectable: cultureInspectable(item) })),
    },
  ];

  const classPopGroups: PopGroup[] = [
    {
      items: DATA.classes.map((item) => ({ id: item.id, inspectable: classInspectable(item) })),
    },
  ];

  const backgrounds = (culture?.backgroundIds ?? [])
    .map((id) => DATA.backgrounds.find((item) => item.id === id))
    .filter((item): item is Background => item !== undefined);

  const backgroundValue = backgrounds.some((item) => item.id === character.backgroundId)
    ? character.backgroundId
    : (backgrounds[0]?.id ?? character.backgroundId);

  const backgroundPopGroups: PopGroup[] = [
    {
      label: culture ? `Backgrounds for ${culture.name}` : undefined,
      items: backgrounds.map((item) => ({
        id: item.id,
        inspectable: backgroundInspectable(item),
      })),
    },
  ];

  const backgroundNames = backgrounds
    .slice(0, 3)
    .map((item) => item.name)
    .join(', ');

  const subEntry = (option: SubOption): Inspectable => ({
    icon: option.icon ?? '',
    name: option.name,
    lines: klass ? subLines(klass, option) : [],
    description: (klass && SUB_DETAILS[klass.key]?.[option.name]?.description) || '',
    wiki: (klass && SUB_DETAILS[klass.key]?.[option.name]?.wiki) || null,
  });

  const subPopGroups: PopGroup[] = [
    {
      items: (klass?.sub?.options ?? [])
        .filter((option) => option.playable)
        .map((option) => ({ id: option.id, inspectable: subEntry(option) })),
    },
  ];

  const stats = derivedStats(character, state.level);
  const displayedInspect =
    inspectedKey?.kind === 'attr'
      ? attrInspectable(character, inspectedKey.key)
      : inspectedKey?.kind === 'stat'
        ? statInspectable(character, state.level, inspectedKey.label)
        : inspected;

  const statRows: [string, number][] = [
    ['Endurance', stats.endurance],
    ['Health', stats.health],
    ['Accuracy', stats.accuracy],
    ['Deflection', stats.deflection],
    ['Fortitude', stats.fortitude],
    ['Reflex', stats.reflex],
    ['Will', stats.will],
  ];

  return (
    <div className="col">
      <section className="panel">
        <h2>Character</h2>
        {isCompanion && (
          <p className="note">
            Story companion. Name, race, culture, background, class and attributes are fixed. Levels 2
            to 16 are yours to plan.
          </p>
        )}
        {isCompanion ? (
          <div className="form ro">
            <span className="form-label">Name</span>
            <span className="ro-value">{character.name}</span>
            <span className="form-label">Race</span>
            <span className="ro-value">{race?.name ?? ''}</span>
            <span className="form-label">Culture</span>
            <span className="ro-value">{culture?.name ?? ''}</span>
            <span className="form-label">Background</span>
            <span className="ro-value">{background?.name ?? ''}</span>
            <span className="form-label">Class</span>
            <span className="ro-value">{klass?.name ?? ''}</span>
            {klass && klass.sub ? (
              <>
                <span className="form-label">{klass.sub.label}</span>
                <span className="ro-value">
                  {klass.sub.options.find((option) => option.id === character.subId)?.name ?? ''}
                </span>
              </>
            ) : null}
          </div>
        ) : (
        <div className="form">
          <label htmlFor="character-name">Name</label>
          <input
            id="character-name"
            type="text"
            maxLength={32}
            value={character.name}
            onChange={(event) => dispatch({ type: 'setName', name: event.target.value })}
          />

          <label htmlFor="character-race">Race</label>
          <PopList
            id="character-race"
            label="Race"
            groups={racePopGroups}
            value={character.raceId}
            onPick={(raceId) => dispatch({ type: 'setRace', raceId })}
            onHover={inspect}
          />
          <span id="character-race-bonus" className="sr-only">
            {race
              ? `Racial bonus: ${attributeBonusLines(race.attrBonus).join(', ')}. Ability: ${race.abilityName}.`
              : ''}
          </span>

          <label htmlFor="character-culture">Culture</label>
          <PopList
            id="character-culture"
            label="Culture"
            groups={culturePopGroups}
            value={character.cultureId}
            onPick={(cultureId) => dispatch({ type: 'setCulture', cultureId })}
            onHover={inspect}
          />
          <span id="character-culture-bonus" className="sr-only">
            {culture
              ? `Culture bonus: ${attributeBonusLines(culture.attrBonus).join(', ')}. Backgrounds: ${backgroundNames}.`
              : ''}
          </span>

          <label htmlFor="character-background">Background</label>
          <PopList
            id="character-background"
            label="Background"
            groups={backgroundPopGroups}
            value={backgroundValue}
            onPick={(backgroundId) => dispatch({ type: 'setBackground', backgroundId })}
            onHover={inspect}
          />
          <span id="character-background-bonus" className="sr-only">
            {background ? `Skill bonus: ${skillLines(background.skillBonus).join(', ')}.` : ''}
          </span>

          <label htmlFor="character-class">Class</label>
          <PopList
            id="character-class"
            label="Class"
            groups={classPopGroups}
            value={character.classId}
            onPick={(classId) => dispatch({ type: 'setClass', classId })}
            needsConfirm={(classId) => classId !== character.classId && hasAnyPick}
            onConfirmNeeded={(classId) => setPendingClassId(classId)}
            onHover={inspect}
          />
          <span id="character-class-bonus" className="sr-only">
            {klass
              ? `Accuracy ${klass.accuracy}, deflection ${klass.deflection}, endurance ${klass.endurancePerLevel} per level. Skill bonus: ${skillLines(klass.skillBonus).join(', ')}.`
              : ''}
          </span>

          {klass && klass.sub ? (
            <>
              <label htmlFor="character-sub">{klass.sub.label}</label>
              <PopList
                id="character-sub"
                label={klass.sub.label}
                groups={subPopGroups}
                value={character.subId}
                shownRow={shownSubRow}
                setShownRow={rememberSubRow}
                onShow={(id) => {
                  // The row this field shows keeps its entry on screen, so a reader can study
                  // the lore before pressing Enter on it.
                  const option = shownSub && shownSub.id === id ? shownSub : null;
                  if (option) inspect(subEntry(option));
                }}
                onPick={(subId) => dispatch({ type: 'setSub', subId })}
                onHover={inspect}
              />
              <span id="character-sub-bonus" className="sr-only">
                {klass.sub.options.find((option) => option.id === character.subId)?.name ?? ''}
              </span>
            </>
          ) : null}
        </div>
        )}

        {displayedInspect !== null && (
          // Visual phone preview only. The field's name and description are already spoken by
          // its label and aria-describedby, so repeating them here would read the name twice.
          <div className="phone-detail" aria-hidden="true">
            <div className="head">
              <Icon file={displayedInspect.icon} label={displayedInspect.name} size={24} />
              <strong>{displayedInspect.name}</strong>
            </div>
            {displayedInspect.description !== '' && <p className="desc">{displayedInspect.description}</p>}
            {displayedInspect.lines.length > 0 && (
              <ul>
                {displayedInspect.lines.map((line, index) => (
                  <li key={index}>{line}</li>
                ))}
              </ul>
            )}
            {displayedInspect.wiki !== null && (
              <a href={displayedInspect.wiki} target="_blank" rel="noreferrer">
                Wiki
              </a>
            )}
          </div>
        )}
      </section>

      <section className="panel">
        <h2>
          Attributes {isCompanion ? null : <span>Points: {attrPointsLeft(character)}</span>}
        </h2>
        {DATA.attributes.map((attribute) => {
          const key = attribute.key;
          const base = character.attrs[key];
          const bonus = attrBonus(character, key);
          const total = base + bonus;
          const effects = attrEffectText(key, total);
          const attrItem = attrInspectable(character, key);
          const showAttr = (source: 'pointer' | 'focus' | 'click') => { inspectSource.current = source; inspectSig.current = JSON.stringify([{ kind: 'attr', key }, attrItem.name, attrItem.lines, attrItem.description]); onInspect(attrItem, source); setInspected(attrItem); setInspectedKey({ kind: 'attr', key }); };
          return (
            <div
              className="attr"
              data-attr={key}
              key={key}
              onMouseEnter={() => showAttr('pointer')}
              onFocusCapture={() => showAttr('focus')}
              onClick={(e) => { const t = e.target; if (t instanceof HTMLElement && t.closest('button')) return; showAttr('click'); }}
            >
              <b title={attribute.name}>{attribute.abbr}</b>
              {isCompanion ? (
                <span className="base">{base}</span>
              ) : (
                <Stepper
                  value={base}
                  onChange={(delta) => dispatch({ type: 'changeAttr', key, delta })}
                  canDec={canChangeAttr(character, key, -1)}
                  canInc={canChangeAttr(character, key, 1)}
                  label={attribute.abbr}
                />
              )}
              <span className="bonus">{bonus !== 0 ? `(${signed(bonus)})` : ''}</span>
              <b className="tot">{total}</b>
              <span className="fx">
                {effects.map((effect, index) => (
                  <span key={index}>
                    {index > 0 && <br />}
                    {effect}
                  </span>
                ))}
              </span>
            </div>
          );
        })}
      </section>

      <section className="panel" aria-label={`Stats at level ${state.level}`}>
        <h2>Stats at level {state.level}</h2>
        <div className="stats">
          {statRows.map(([label, value]) => {
            const statItem = statInspectable(character, state.level, label);
            const show = (source: 'pointer' | 'focus' | 'click') => { inspectSource.current = source; inspectSig.current = JSON.stringify([{ kind: 'stat', label }, statItem.name, statItem.lines, statItem.description]); onInspect(statItem, source); setInspected(statItem); setInspectedKey({ kind: 'stat', label }); };
            return (
              <div
                key={label}
                className="stat-row"
                data-stat={label.toLowerCase()}
                tabIndex={0}
                role="group"
                aria-label={`${label}: ${value}`}
                aria-description={statItem.description}
                onMouseEnter={() => show('pointer')}
                onFocus={() => show('focus')}
                onClick={() => show('click')}
                onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); show('click'); } }}
              >
                <span>{label}</span>
                <b>{value}</b>
              </div>
            );
          })}
        </div>
      </section>

      <ConfirmDialog
        open={pendingClassId !== null}
        title="Change class?"
        body="This removes every ability and talent you picked for this character."
        confirmLabel="Change class"
        onConfirm={() => {
          if (pendingClassId !== null) {
            dispatch({ type: 'setClass', classId: pendingClassId });
          }
          setPendingClassId(null);
        }}
        onCancel={() => setPendingClassId(null)}
      />
    </div>
  );
}


