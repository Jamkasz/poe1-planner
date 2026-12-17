import { useCallback, useEffect, useRef, useState } from 'react';
import type { Dispatch } from 'react';
import { DATA } from '../data';
import type { Background, ClassDef, Culture, Race, SkillKey, SubOption } from '../data/types';
import { attrBonus, attrEffectText, attrPointsLeft, canChangeAttr } from '../rules/attrs';
import type { Action, State } from '../rules/reducer';
import { derivedStats } from '../rules/stats';
import type { Inspectable } from './App';
import type { OnInspect } from './InfoPanel';
import { attrInspectable, statInspectable } from './statInspect';
import { attributeBonusLines } from './attrLines';
import ConfirmDialog from './ConfirmDialog';
import PopList from './PopList';
import type { PopGroup } from './PopList';
import { SUB_DETAILS, subLines } from './spiritForm';
import Stepper from './Stepper';

type CharacterPanelProps = {
  state: State;
  dispatch: Dispatch<Action>;
  onInspect: OnInspect;
  onLoreLeave?: () => void;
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

export default function CharacterPanel({ state, dispatch, onInspect, onLoreLeave }: CharacterPanelProps) {
  const [pendingClassId, setPendingClassId] = useState<number | null>(null);
  const [shortKey, setShortKey] = useState<{ kind: 'attr' | 'stat'; key: string } | null>(null);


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


  const lastShortSig = useRef('');
  const lastShortKey = useRef<{ kind: string; key: string } | null>(null);
  useEffect(() => {
    if (!shortKey || !character) return;
    const fresh =
      shortKey.kind === 'attr'
        ? attrInspectable(character, shortKey.key as import('../data/types').AttrKey)
        : statInspectable(character, state.level, shortKey.key);
    const sig = JSON.stringify([fresh.name, fresh.description, fresh.lines]);
    const sameKey = lastShortKey.current?.kind === shortKey.kind && lastShortKey.current?.key === shortKey.key;
    lastShortKey.current = shortKey;
    if (!sameKey) {
      lastShortSig.current = sig;
      return;
    }
    if (sig === lastShortSig.current) return;
    lastShortSig.current = sig;
    onInspect({ item: fresh, kind: 'short', source: 'focus', anchor: null });
  }, [shortKey, character, state.level, onInspect]);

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
    if (race && previous[0] !== race.id) onInspect({ item: raceInspectable(race), kind: 'long', source: 'pointer' });
    else if (culture && previous[1] !== culture.id) onInspect({ item: cultureInspectable(culture), kind: 'long', source: 'pointer' });
    else if (background && previous[2] !== background.id) onInspect({ item: backgroundInspectable(background), kind: 'long', source: 'pointer' });
    else if (klass && previous[3] !== klass.id) onInspect({ item: classInspectable(klass), kind: 'long', source: 'pointer' });
  }, [race, culture, background, klass, onInspect]);

  // A new class has its own sub-choices, so any row remembered from the last class is dropped.
  const shownSub =
    klass && klass.id === rememberedSubClass
      ? klass.sub?.options.find((option) => option.id === shownSubRow)
      : undefined;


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
            onHover={onInspect} onLoreLeave={onLoreLeave}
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
            onHover={onInspect} onLoreLeave={onLoreLeave}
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
            onHover={onInspect} onLoreLeave={onLoreLeave}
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
            onHover={onInspect} onLoreLeave={onLoreLeave}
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
                  if (option) onInspect({ item: subEntry(option), kind: 'long', source: 'focus', pin: false });
                }}
                onPick={(subId) => dispatch({ type: 'setSub', subId })}
                onHover={onInspect} onLoreLeave={onLoreLeave}
              />
              <span id="character-sub-bonus" className="sr-only">
                {klass.sub.options.find((option) => option.id === character.subId)?.name ?? ''}
              </span>
            </>
          ) : null}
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
          const showAttr = (source: 'pointer' | 'focus' | 'click', anchor: HTMLElement | null) => {
            setShortKey({ kind: 'attr', key });
            onInspect({ item: attrItem, kind: 'short', source, anchor });
          };
          return (
            <div
              className="attr attr-inspect"
              data-attr={key}
              key={key}
              onMouseEnter={(e) => showAttr('pointer', e.currentTarget as HTMLElement)}
              onMouseLeave={() => onInspect({ item: null, kind: 'short', source: 'pointer', anchor: null })}
              onFocusCapture={(e) => showAttr('focus', e.currentTarget as HTMLElement)}
              onClick={(e) => showAttr('click', e.currentTarget as HTMLElement)}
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
            const show = (source: 'pointer' | 'focus' | 'click', anchor: HTMLElement | null) => {
              setShortKey({ kind: 'stat', key: label });
              onInspect({ item: statItem, kind: 'short', source, anchor });
            };
            return (
              <div
                key={label}
                className="stat-row"
                data-stat={label.toLowerCase()}
                tabIndex={0}
                role="group"
                aria-label={`${label}: ${value}`}
                aria-description={statItem.description}
                onMouseEnter={(e) => show('pointer', e.currentTarget as HTMLElement)}
                onMouseLeave={() => onInspect({ item: null, kind: 'short', source: 'pointer', anchor: null })}
                onFocus={(e) => show('focus', e.currentTarget as HTMLElement)}
                onClick={(e) => show('click', e.currentTarget as HTMLElement)}
                onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); show('click', e.currentTarget as HTMLElement); } }}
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


