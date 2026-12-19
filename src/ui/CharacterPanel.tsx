import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { Dispatch } from 'react';
import { DATA } from '../data';
import type { Background, ClassDef, Culture, Race, SkillKey, SubOption } from '../data/types';
import { attrBonus, attrEffectText, attrPointsLeft, attrTotal, canChangeAttr } from '../rules/attrs';
import { gearEffectsForCharacter } from '../rules/gearEffects';
import type { DefenseKey } from '../rules/gearEffects';
import type { Action, State } from '../rules/reducer';
import { derivedStats } from '../rules/stats';
import type { Inspectable } from './App';
import type { LoreRequest, OnInspect, OnShortChange } from './InfoPanel';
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
  onRefreshLore: LoreRequest;
  onShortBlur: (event: import('react').FocusEvent<HTMLElement>) => void;
  onShortChanged: OnShortChange;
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

export default function CharacterPanel({ state, dispatch, onInspect, onRefreshLore, onShortBlur, onShortChanged }: CharacterPanelProps) {
  const [pendingClassId, setPendingClassId] = useState<number | null>(null);

  // Keep the reading drawer on the just-selected identity entry after a real selection.
  const selection = useRef('');
  const selectionNow = `${state.build.active}:${state.build.slots[state.build.active - 1]?.raceId}:${state.build.slots[state.build.active - 1]?.cultureId}:${state.build.slots[state.build.active - 1]?.backgroundId}:${state.build.slots[state.build.active - 1]?.classId}`;
  useEffect(() => {
    if (selection.current === selectionNow) return;
    selection.current = selectionNow;
  }, [selectionNow]);

  // The sub-choice row the picker last showed; its entry stays on screen after the list closes.
  const [shownSub, setShownSub] = useState<{ id: number; classId: number } | null>(null);
  const rememberSubRow = useCallback(
    (id: number | null) => {
      setShownSub(id === null ? null : { id, classId: state.build.slots[state.build.active - 1]?.classId ?? -1 });
    },
    [state.build],
  );
  const character = state.build.slots[state.build.active - 1];


  const race = DATA.races.find((item) => item.id === character?.raceId);
  const culture = DATA.cultures.find((item) => item.id === character?.cultureId);
  const background = DATA.backgrounds.find((item) => item.id === character?.backgroundId);
  const klass = DATA.classes.find((item) => item.id === character?.classId);
  const subOption = klass?.sub?.options.find((option) => option.id === character?.subId);
  const identityOwner = `${state.build.mode}:${state.build.active}:${character?.kind ?? 'none'}:${character?.companionId ?? 'custom'}:${character?.name ?? ''}`;
  const loreIds = [
    race ? race.name : null,
    culture ? culture.name : null,
    background ? background.name : null,
    klass ? klass.name : null,
    subOption ? subOption.name : null,
  ].filter((id): id is string => id !== null).join('|');

  // Identity controls also change the selected entity. If the open/pinned reading entry is
  // replaced by that change, fall back rather than leaving the old character's or class's lore.
  useEffect(() => {
    onRefreshLore(`${identityOwner}|${loreIds}`);
  }, [identityOwner, loreIds, onRefreshLore]);
  // Selecting an identity replaces the reading content with that newly selected entry.
  const selectedIdentity = useRef<{ key: string; race?: string; culture?: string; background?: string; klass?: string } | null>(null);
  useEffect(() => {
    const now = { key: `${state.build.active}`, race: race?.name, culture: culture?.name, background: background?.name, klass: klass?.name };
    const before = selectedIdentity.current;
    selectedIdentity.current = now;
    // First render and slot switches only record the selection; a change in one field shows that field.
    if (before === null || before.key !== now.key) return;
    // A real selection pins its entry, so Escape later returns to it.
    const pinned = (item: Inspectable, entryId: string) => onInspect({ item, kind: 'long', source: 'focus', entryId });
    if (klass && before.klass !== now.klass) pinned(classInspectable(klass), `class:${klass.id}`);
    else if (race && before.race !== now.race) pinned(raceInspectable(race), `race:${race.id}`);
    else if (culture && before.culture !== now.culture) pinned(cultureInspectable(culture), `culture:${culture.id}`);
    else if (background && before.background !== now.background) pinned(backgroundInspectable(background), `background:${background.id}`);
  }, [state.build.active, race, culture, background, klass, onInspect]);

  // A new class has its own sub-choices, so any row remembered from the last class is dropped.
  const shownSubOption =
    klass && shownSub?.classId === klass.id
      ? klass.sub?.options.find((option) => option.id === shownSub.id)
      : undefined;


  const shortValues = useMemo(
    () =>
      character
        ? [
            ...DATA.attributes.map((attribute) => ({
              id: `attr:${attribute.key}`,
              value: attrInspectable(character, attribute.key),
            })),
            ...(['Endurance', 'Health', 'Accuracy', 'Deflection', 'Fortitude', 'Reflex', 'Will'] as const).map((label) => ({
              id: `stat:${label.toLowerCase()}`,
              value: statInspectable(character, state.level, label),
            })),
          ]
        : [],
    [character, state.level],
  );
  const shortSig = shortValues
    .map(({ id, value }) => `${id}|${value.name}|${value.description}|${value.lines.join('~')}`)
    .join('\n');
  const lastShortSig = useRef('');
  useEffect(() => {
    if (lastShortSig.current === shortSig) return;
    lastShortSig.current = shortSig;
    for (const { id, value } of shortValues) onShortChanged(id, value);
  }, [shortSig, shortValues, onShortChanged]);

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
    items: list.map((item) => ({ id: item.id, inspectable: raceInspectable(item), entryId: `race:${item.id}` })),
  }));

  const culturePopGroups: PopGroup[] = [
    {
      items: DATA.cultures
        .filter((item) => item.playable)
        .map((item) => ({ id: item.id, inspectable: cultureInspectable(item), entryId: `culture:${item.id}` })),
    },
  ];

  const classPopGroups: PopGroup[] = [
    {
      items: DATA.classes.map((item) => ({ id: item.id, inspectable: classInspectable(item), entryId: `class:${item.id}` })),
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
        entryId: `background:${item.id}`,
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
        .map((option) => ({ id: option.id, inspectable: subEntry(option), entryId: `sub:${klass?.id}:${option.id}` })),
    },
  ];

  const stats = derivedStats(character, state.level);
  const gearEffects = gearEffectsForCharacter(character);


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
            onHover={onInspect}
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
            onHover={onInspect}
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
            onHover={onInspect}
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
            onHover={onInspect}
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
                shownRow={shownSub?.classId === klass.id ? shownSub.id : null}
                setShownRow={rememberSubRow}
                onShow={(id, source) => {
                  // The row this field shows keeps its entry on screen, so a reader can study
                  // the lore before pressing Enter on it.
                  const option = shownSubOption && shownSubOption.id === id ? shownSubOption : null;
                  if (option) onInspect({ item: subEntry(option), kind: 'long', source, entryId: `sub:${klass?.id}:${option.id}` });
                }}
                onPick={(subId) => dispatch({ type: 'setSub', subId })}
                onHover={onInspect}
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
          const gearBonus = gearEffects[key]?.value ?? 0;
          const totalBonus = bonus + gearBonus;
          const total = attrTotal(character, key);
          const effects = attrEffectText(key, total);
          const attrItem = attrInspectable(character, key);
          const attrId = `attr:${key}`;
          const showAttr = (source: 'pointer' | 'focus' | 'click', anchor: HTMLElement | null) => {
            onInspect({ item: attrItem, kind: 'short', source, entryId: attrId, anchor });
          };
          return (
            <div
              className="attr attr-inspect"
              data-attr={key}
              key={key}
              onMouseEnter={(e) => showAttr('pointer', e.currentTarget)}
              onMouseLeave={(e) => onInspect({ item: attrItem, kind: 'short', source: 'pointer', entryId: attrId, anchor: e.currentTarget as HTMLElement, leaving: true })}
              onFocusCapture={(e) => showAttr('focus', e.currentTarget)}
              onBlur={onShortBlur}
              onClick={(e) => showAttr('click', e.currentTarget)}
              onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); showAttr('click', e.currentTarget); } }}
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
              <span className="bonus">{totalBonus !== 0 ? `(${signed(totalBonus)})` : ''}</span>
              <b className={gearBonus !== 0 ? 'tot gear-mod' : 'tot'}>
                {total}
                {gearBonus !== 0 && (
                  <span className="gear-mark" aria-label={`includes ${signed(gearBonus)} from gear`}>+</span>
                )}
              </b>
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
            const statId = `stat:${label.toLowerCase()}`;
            const statKey = label.toLowerCase();
            const directGearBonus =
              statKey === 'deflection' || statKey === 'fortitude' || statKey === 'reflex' || statKey === 'will'
                ? (gearEffects[statKey as DefenseKey]?.value ?? 0)
                : 0;
            const show = (source: 'pointer' | 'focus' | 'click', anchor: HTMLElement | null) => {
              onInspect({ item: statItem, kind: 'short', source, entryId: statId, anchor });
            };
            return (
              <div
                key={label}
                className="stat-row"
                data-stat={statKey}
                tabIndex={0}
                role="group"
                aria-label={
                  directGearBonus !== 0
                    ? `${label}: ${value}, includes ${signed(directGearBonus)} from gear`
                    : `${label}: ${value}`
                }
                aria-description={statItem.description}
                onMouseEnter={(e) => show('pointer', e.currentTarget)}
                onMouseLeave={(e) => onInspect({ item: statItem, kind: 'short', source: 'pointer', entryId: statId, anchor: e.currentTarget, leaving: true })}
                onFocus={(e) => show('focus', e.currentTarget)}
                onBlur={onShortBlur}
                onClick={(e) => show('click', e.currentTarget)}
                onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); show('click', e.currentTarget); } }}
              >
                <span>{label}</span>
                <b className={directGearBonus !== 0 ? 'gear-mod' : undefined}>
                  {value}
                  {directGearBonus !== 0 && (
                    <span className="gear-mark" aria-hidden="true">+</span>
                  )}
                </b>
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
        returnTo="#character-class"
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


