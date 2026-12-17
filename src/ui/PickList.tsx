import { Fragment, useState } from 'react';
import type { Inspectable, InspectSource } from './App';
import Icon from './Icon';

export type PickItem = {
  id: number;
  icon: string;
  name: string;
  sub: string;
  detail: Inspectable;
};

type PickListProps = {
  items: PickItem[];
  pickedIds: number[];
  canPickMore: boolean;
  readOnly: boolean;
  /** The rows whose pick the planner re-laid out when a link opened; each gets a plain "moved" label. */
  movedIds?: number[];
  onToggle: (id: number) => void;
  onInspect: (id: number | null, source: InspectSource) => void;
  /** Lets the phone view hide its separate drawer while this row's inline detail is expanded. */
  onToggleOpenChange?: (id: number, open: boolean) => void;
};

export default function PickList({
  items,
  pickedIds,
  canPickMore,
  readOnly,
  movedIds = [],
  onToggle,
  onInspect,
  onToggleOpenChange,
}: PickListProps) {
  const [expandedId, setExpandedId] = useState<number | null>(null);
  const sorted = [...items].sort((a, b) => a.name.localeCompare(b.name));

  return (
    <ul className={readOnly ? 'picklist read-only' : 'picklist'}>
      {sorted.map((item) => {
        const picked = pickedIds.includes(item.id);
        const expanded = expandedId === item.id;
        return (
          <Fragment key={item.id}>
            <li
              className={picked ? 'pickrow picked' : 'pickrow'}
              tabIndex={0}
              aria-expanded={expanded}
              aria-label={movedIds?.includes(item.id) ? `Pick ${item.name}` : undefined}
              onMouseEnter={() => onInspect(item.id, 'pointer')}
              onFocus={() => onInspect(item.id, 'focus')}
              onClick={() => {
                const next = expanded ? null : item.id;
                setExpandedId(next);
                onInspect(item.id, 'click');
                onToggleOpenChange?.(item.id, next !== null);
              }}
            >
              <span className="pico">
                <Icon file={item.icon} label={item.name} size={24} picked={picked} />
              </span>
              <span className="pnm">{item.name}</span>
              <span className="pfx">{item.sub}</span>
              {movedIds?.includes(item.id) && <span className="pmv">moved</span>}
              {!readOnly && (
                <button
                  type="button"
                  className="pbtn"
                  aria-pressed={picked}
                  aria-label={`${picked ? 'Unpick' : 'Pick'} ${item.name}`}
                  disabled={!picked && !canPickMore}
                  onClick={(event) => {
                    event.stopPropagation();
                    onToggle(item.id);
                  }}
                >
                  {picked ? 'Unpick' : 'Pick'}
                </button>
              )}
            </li>
            {expanded && (
              <li className="inline">
                <div className="phone-detail">
                  {item.detail.description !== '' && (
                    <p className="desc">{item.detail.description}</p>
                  )}
                  {item.detail.lines.length > 0 && (
                    <ul>
                      {item.detail.lines.map((line, index) => (
                        <li key={index}>{line}</li>
                      ))}
                    </ul>
                  )}
                  {item.detail.wiki !== null && (
                    <a href={item.detail.wiki} target="_blank" rel="noreferrer">
                      Wiki
                    </a>
                  )}
                </div>
              </li>
            )}
          </Fragment>
        );
      })}
    </ul>
  );
}
