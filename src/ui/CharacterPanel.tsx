import { useState } from 'react';
import type { Dispatch } from 'react';
import { DATA } from '../data';
import type { AttrKey, Background, ClassDef, Culture, Race, SkillKey } from '../data/types';
import { attrBonus, attrEffectText, attrPointsLeft, canChangeAttr } from '../rules/attrs';
import type { Action, State } from '../rules/reducer';
import { derivedStats } from '../rules/stats';
import type { Inspectable } from './App';
import Icon from './Icon';
import Stepper from './Stepper';

type CharacterPanelProps = {
  state: State;
  dispatch: Dispatch<Action>;
  onInspect: (item: Inspectable | null) => void;
};

function signed(value: number): string {
  return value > 0 ? `+${value}` : `${value}`;
}

function attributeBonusLines(bonus: Partial<Record<AttrKey, number>>): string[] {
  return Object.entries(bonus).map(([key, value]) => {
    const attribute = DATA.attributes.find((item) => item.key === key);
    return `${signed(value ?? 0)} ${attribute?.name ?? key}`;
  });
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
    icon: '',
    name: culture.name,
    lines: attributeBonusLines(culture.attrBonus),
    description: culture.description,
    wiki: null,
  };
}

function backgroundInspectable(background: Background): Inspectable {
  return {
    icon: '',
    name: background.name,
    lines: skillLines(background.skillBonus),
    description: background.description,
    wiki: null,
  };
}

export default function CharacterPanel({ state, dispatch, onInspect }: CharacterPanelProps) {
  const [inspected, setInspected] = useState<Inspectable | null>(null);
  const character = state.build.slots[state.build.active];

  if (!character) return null;

  const inspect = (item: Inspectable) => {
    setInspected(item);
    onInspect(item);
  };

  const race = DATA.races.find((item) => item.id === character.raceId);
  const culture = DATA.cultures.find((item) => item.id === character.cultureId);
  const background = DATA.backgrounds.find((item) => item.id === character.backgroundId);
  const klass = DATA.classes.find((item) => item.id === character.classId);

  const raceGroups = new Map<string, Race[]>();
  for (const item of DATA.races) {
    if (!item.playable) continue;
    const list = raceGroups.get(item.group) ?? [];
    list.push(item);
    raceGroups.set(item.group, list);
  }

  const backgrounds = (culture?.backgroundIds ?? [])
    .map((id) => DATA.backgrounds.find((item) => item.id === id))
    .filter((item): item is Background => item !== undefined);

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
          <select
            id="character-race"
            value={character.raceId}
            onMouseEnter={() => {
              if (race) inspect(raceInspectable(race));
            }}
            onFocus={() => {
              if (race) inspect(raceInspectable(race));
            }}
            onChange={(event) => {
              const raceId = Number(event.target.value);
              dispatch({ type: 'setRace', raceId });
              const next = DATA.races.find((item) => item.id === raceId);
              if (next) inspect(raceInspectable(next));
            }}
          >
            {[...raceGroups.entries()].map(([group, list]) => (
              <optgroup key={group} label={group}>
                {list.map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.name}
                  </option>
                ))}
              </optgroup>
            ))}
          </select>

          <label htmlFor="character-culture">Culture</label>
          <select
            id="character-culture"
            value={character.cultureId}
            onMouseEnter={() => {
              if (culture) inspect(cultureInspectable(culture));
            }}
            onFocus={() => {
              if (culture) inspect(cultureInspectable(culture));
            }}
            onChange={(event) => {
              const cultureId = Number(event.target.value);
              dispatch({ type: 'setCulture', cultureId });
              const next = DATA.cultures.find((item) => item.id === cultureId);
              if (next) inspect(cultureInspectable(next));
            }}
          >
            {DATA.cultures
              .filter((item) => item.playable)
              .map((item) => (
                <option key={item.id} value={item.id}>
                  {item.name}
                </option>
              ))}
          </select>

          <label htmlFor="character-background">Background</label>
          <select
            id="character-background"
            value={character.backgroundId}
            onMouseEnter={() => {
              if (background) inspect(backgroundInspectable(background));
            }}
            onFocus={() => {
              if (background) inspect(backgroundInspectable(background));
            }}
            onChange={(event) => {
              const backgroundId = Number(event.target.value);
              dispatch({ type: 'setBackground', backgroundId });
              const next = DATA.backgrounds.find((item) => item.id === backgroundId);
              if (next) inspect(backgroundInspectable(next));
            }}
          >
            {backgrounds.map((item) => (
              <option key={item.id} value={item.id}>
                {item.name}
              </option>
            ))}
          </select>

          <label htmlFor="character-class">Class</label>
          <select
            id="character-class"
            value={character.classId}
            onMouseEnter={() => {
              if (klass) inspect(classInspectable(klass));
            }}
            onFocus={() => {
              if (klass) inspect(classInspectable(klass));
            }}
            onChange={(event) => {
              const classId = Number(event.target.value);
              dispatch({ type: 'setClass', classId });
              const next = DATA.classes.find((item) => item.id === classId);
              if (next) inspect(classInspectable(next));
            }}
          >
            {DATA.classes.map((item) => (
              <option key={item.id} value={item.id}>
                {item.name}
              </option>
            ))}
          </select>

          {klass && klass.sub ? (
            <>
              <label htmlFor="character-sub">{klass.sub.label}</label>
              <select
                id="character-sub"
                value={character.subId ?? ''}
                onChange={(event) => dispatch({ type: 'setSub', subId: Number(event.target.value) })}
              >
                {klass.sub.options
                  .filter((option) => option.playable)
                  .map((option) => (
                    <option key={option.id} value={option.id}>
                      {option.name}
                    </option>
                  ))}
              </select>
            </>
          ) : null}
        </div>

        {inspected !== null && (
          <div className="phone-detail">
            <div className="head">
              <Icon file={inspected.icon} label={inspected.name} size={24} />
              <strong>{inspected.name}</strong>
            </div>
            {inspected.description !== '' && <p className="desc">{inspected.description}</p>}
            {inspected.lines.length > 0 && (
              <ul>
                {inspected.lines.map((line, index) => (
                  <li key={index}>{line}</li>
                ))}
              </ul>
            )}
            {inspected.wiki !== null && (
              <a href={inspected.wiki} target="_blank" rel="noreferrer">
                Wiki
              </a>
            )}
          </div>
        )}
      </section>

      <section className="panel">
        <h2>
          Attributes <span>Points: {attrPointsLeft(character)}</span>
        </h2>
        {DATA.attributes.map((attribute) => {
          const key = attribute.key;
          const base = character.attrs[key];
          const bonus = attrBonus(character, key);
          const total = base + bonus;
          const effects = attrEffectText(key, total);
          return (
            <div className="attr" data-attr={key} key={key}>
              <b>{attribute.abbr}</b>
              <Stepper
                value={base}
                onChange={(delta) => dispatch({ type: 'changeAttr', key, delta })}
                canDec={canChangeAttr(character, key, -1)}
                canInc={canChangeAttr(character, key, 1)}
                label={attribute.abbr}
              />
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
          {statRows.map(([label, value]) => (
            <div key={label}>
              <span>{label}</span>
              <b>{value}</b>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
