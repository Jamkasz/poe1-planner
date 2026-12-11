import { Fragment, useEffect, useRef, useState } from 'react';
import type { Inspectable } from './App';
import Icon from './Icon';
import { rowEffect } from './rowEffect';

export type PopItem = {
  id: number;
  inspectable: Inspectable;
};

export type PopGroup = {
  label?: string;
  items: PopItem[];
};

type PopListProps = {
  id: string;
  label: string;
  groups: PopGroup[];
  value: number;
  onPick: (id: number) => void;
  onHover: (item: Inspectable) => void;
};

export default function PopList({ id, label, groups, value, onPick, onHover }: PopListProps) {
  const [open, setOpen] = useState(false);
  const wrapRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);

  const items = groups.flatMap((group) => group.items);
  const selected = items.find((item) => item.id === value);

  useEffect(() => {
    if (!open) return;
    const handlePointerDown = (event: PointerEvent) => {
      if (wrapRef.current && !wrapRef.current.contains(event.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener('pointerdown', handlePointerDown);
    return () => document.removeEventListener('pointerdown', handlePointerDown);
  }, [open]);

  const close = () => {
    setOpen(false);
    triggerRef.current?.focus();
  };

  return (
    <div
      className="popwrap"
      ref={wrapRef}
      onKeyDown={(event) => {
        if (!open) return;
        if (event.key === 'Escape') {
          event.preventDefault();
          close();
        } else if (event.key === 'Tab') {
          setOpen(false);
        }
      }}
    >
      <button
        type="button"
        id={id}
        ref={triggerRef}
        className="pfield"
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={`${id}-list`}
        aria-describedby={`${id}-bonus`}
        onClick={() => setOpen((current) => !current)}
        onFocus={() => {
          if (selected) onHover(selected.inspectable);
        }}
      >
        {selected ? (
          <>
            <span className="opt-ico" aria-hidden="true">
              <Icon file={selected.inspectable.icon} label={selected.inspectable.name} size={24} />
            </span>
            <span className="pfield-name">{selected.inspectable.name}</span>
          </>
        ) : (
          <span className="pfield-name">{label}</span>
        )}
        <span className="chev" aria-hidden="true" />
      </button>

      {open && (
        <ul className="pop" id={`${id}-list`} role="listbox" aria-label={label}>
          {groups.map((group, groupIndex) => (
            <Fragment key={group.label ?? groupIndex}>
              {group.label ? (
                <li className="grp" role="presentation">
                  {group.label}
                </li>
              ) : null}
              {group.items.map((item) => {
                const effect = rowEffect(item.inspectable.lines);
                const current = item.id === value;
                return (
                  <li
                    key={item.id}
                    id={`${id}-option-${item.id}`}
                    className={current ? 'opt current' : 'opt'}
                    role="option"
                    aria-selected={current}
                    onMouseEnter={() => onHover(item.inspectable)}
                    onClick={() => {
                      onPick(item.id);
                      close();
                    }}
                  >
                    <span className="opt-ico" aria-hidden="true">
                      <Icon
                        file={item.inspectable.icon}
                        label={item.inspectable.name}
                        size={24}
                        picked={current}
                      />
                    </span>
                    <div>
                      <span className="nm">
                        {item.inspectable.name}
                        {current ? (
                          <>
                            {' '}
                            <span className="now">current</span>
                          </>
                        ) : null}
                      </span>
                      {effect !== null && <span className="fx2">{effect}</span>}
                    </div>
                  </li>
                );
              })}
            </Fragment>
          ))}
        </ul>
      )}
    </div>
  );
}
