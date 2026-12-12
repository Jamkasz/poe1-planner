import type { Dispatch } from 'react';
import { DATA } from '../data';
import type { Action, State } from '../rules/reducer';
import {
  canLowerSkill,
  canRaiseSkill,
  skillPointsLeft,
  skillRank,
  skillTotal,
} from '../rules/skills';
import type { Inspectable } from './App';
import Stepper from './Stepper';

type LevelPanelProps = {
  state: State;
  dispatch: Dispatch<Action>;
  onInspect: (item: Inspectable | null) => void;
};

function signed(value: number): string {
  return value > 0 ? `+${value}` : `${value}`;
}

export default function LevelPanel({ state, dispatch }: LevelPanelProps) {
  const character = state.build.slots[state.build.active];
  if (!character) return null;

  const level = state.level;
  const points = skillPointsLeft(character, level);

  return (
    <div className="col">
      <section className="panel" aria-label="Levels">
        <h2>Level {level}</h2>
        <div className="strip" role="group" aria-label="Choose a level">
          <button
            type="button"
            aria-label="Previous level"
            disabled={level <= 1}
            onClick={() => dispatch({ type: 'selectLevel', level: level - 1 })}
          >
            &lt;
          </button>
          {Array.from({ length: 16 }, (_, index) => index + 1).map((value) => (
            <button
              key={value}
              type="button"
              className={value === level ? 'on' : undefined}
              aria-pressed={value === level}
              onClick={() => dispatch({ type: 'selectLevel', level: value })}
            >
              {value}
            </button>
          ))}
          <button
            type="button"
            aria-label="Next level"
            disabled={level >= 16}
            onClick={() => dispatch({ type: 'selectLevel', level: level + 1 })}
          >
            &gt;
          </button>
        </div>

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
      </section>
    </div>
  );
}
