import { useEffect, useRef, useState } from 'react';
import type { Inspectable, InspectSource } from './App';
import Icon from './Icon';

export type InspectKind = 'short' | 'long';

export type InspectRequest =
  | {
      item: Inspectable | null;
      kind: 'short';
      source: InspectSource;
      /** The inspectable's identity in the active character's current data. */
      entryId: string;
      /** The control that opened the card, kept across value refreshes. */
      anchor: HTMLElement | null;
      /** Recompute the open card without changing its anchor or announcement. */
      refresh?: boolean;
      /** True when the pointer has left the trigger row. */
      leaving?: boolean;
    }
  | {
      item: Inspectable;
      kind: 'long';
      source: InspectSource;
      entryId: string;
      /** True when the user clicked/tapped a long-lore entry (pins it). */
      pin?: boolean;
    }
  | { item: null; kind: 'long'; clear?: boolean };

export type OnInspect = (request: InspectRequest) => void;

export type LoreRequest = (entryId: string | null) => void;
export type OnShortChange = (entryId: string, item: Inspectable) => void;

function clamp(n: number, min: number, max: number) {
  return Math.max(min, Math.min(max, n));
}

function phoneMedia() {
  return typeof window.matchMedia === 'function' ? window.matchMedia('(max-width: 720px)') : { matches: false, disabled: true };
}

type ShortCardProps = {
  item: Inspectable | null;
  anchor: HTMLElement | null;
  open: boolean;
  source?: InspectSource;
  long?: boolean;
  onCardEnter: () => void;
  onCardLeave: () => void;
  onBlur: (event: React.FocusEvent<HTMLElement>) => void;
};

export function ShortCard({ item, anchor, open, source = 'pointer', long = false, onCardEnter, onCardLeave, onBlur }: ShortCardProps) {
  const ref = useRef<HTMLDivElement>(null);
  const [style, setStyle] = useState<React.CSSProperties>({});

  useEffect(() => {
    if (!open || !item || !anchor) return;
    const place = () => {
      const a = anchor.getBoundingClientRect();
      const card = ref.current;
      const vw = Math.min(document.documentElement.clientWidth || window.innerWidth, window.innerWidth);
      const vh = window.innerHeight;
      const phone = phoneMedia().matches || (vw <= 720 && typeof window.matchMedia !== 'function');
      const margin = 8;
      const cardW = Math.max(180, Math.min(long ? 360 : 352, vw - margin * 2));
      const cap = long ? Math.min(320, Math.round(vh * 0.6)) : 420;
      const cardH = card ? Math.min(card.offsetHeight, cap) : 200;
      const apply = (css: React.CSSProperties) =>
        setStyle((prev) => (prev.left === css.left && prev.top === css.top && prev.width === css.width && prev.maxHeight === css.maxHeight && prev.position === css.position ? prev : css));
      if (phone) {
        // The card is part of the page just below the tapped row, so it scrolls with the row and
        // never leaves the visible width.
        const base = (card?.offsetParent ?? document.documentElement).getBoundingClientRect();
        const left = clamp(a.left, margin, Math.max(margin, vw - margin - cardW)) - base.left;
        const top = a.bottom + 8 - base.top;
        apply({ position: 'absolute', left, top, width: cardW, maxWidth: `${vw - margin * 2}px`, maxHeight: 'min(50vh, 420px)', overflowY: 'auto', zIndex: 40 });
        requestAnimationFrame(() => {
          const c = ref.current;
          if (!c) return;
          const r = c.getBoundingClientRect();
          if (r.bottom > vh - margin) {
            const wanted = Math.min(r.bottom - (vh - margin), Math.max(0, anchor.getBoundingClientRect().top - margin));
            if (wanted > 0) window.scrollBy({ top: wanted, behavior: 'smooth' });
          }
        });
        return;
      }
      // Desktop: beside the row when there is room, otherwise below or above it. The card never
      // overlaps its row, or the pointer would leave the row and the card would flicker.
      let left: number;
      let top: number;
      let maxHeight = cap;
      if (a.right + 16 + cardW <= vw - margin) {
        left = a.right + 16;
        top = clamp(a.top, margin, Math.max(margin, vh - margin - cardH));
      } else if (a.left - 16 - cardW >= margin) {
        left = a.left - 16 - cardW;
        top = clamp(a.top, margin, Math.max(margin, vh - margin - cardH));
      } else {
        left = clamp(a.left, margin, Math.max(margin, vw - margin - cardW));
        const below = vh - margin - (a.bottom + 8);
        const above = a.top - 8 - margin;
        if (below >= Math.min(cardH, 160) || below >= above) {
          top = a.bottom + 8;
          maxHeight = Math.max(80, Math.min(cap, below));
        } else {
          maxHeight = Math.max(80, Math.min(cap, above));
          top = a.top - 8 - Math.min(cardH, maxHeight);
        }
      }
      apply({ position: 'fixed', left, top, width: cardW, maxWidth: `calc(100vw - ${margin * 2}px)`, maxHeight: `${maxHeight}px`, overflowY: 'auto', zIndex: 40 });
    };
    place();
    const raf = requestAnimationFrame(place);
    window.addEventListener('resize', place);
    window.addEventListener('scroll', place, true);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener('resize', place);
      window.removeEventListener('scroll', place, true);
    };
  }, [open, item, anchor, long]);

  if (!open || !item) return null;
  return (
    <div
      ref={ref}
      className={long ? 'info-card info-card-long' : 'info-card'}
      role="region"
      aria-label={long ? 'Entry details' : 'Stat details'}
      aria-live={source === 'pointer' ? 'off' : 'polite'}
      tabIndex={-1}
      style={style}
      onMouseEnter={onCardEnter}
      onMouseLeave={onCardLeave}
      onBlur={onBlur}
    >
      {long && item.icon ? (
        <div className="info-card-head">
          <Icon file={item.icon} label={item.name} size={40} />
          <h3>{item.name}</h3>
        </div>
      ) : (
        <h3>{item.name}</h3>
      )}
      {item.description !== '' && <p className="info-card-desc">{item.description}</p>}
      {item.lines.length > 0 && (
        <ul className="info-card-lines">
          {item.lines.map((line, i) => (
            <li key={i}>{line}</li>
          ))}
        </ul>
      )}
      {long && item.wiki !== null && (
        <div className="info-card-wiki">
          <a href={item.wiki} target="_blank" rel="noreferrer">
            Wiki
          </a>
        </div>
      )}
    </div>
  );
}

export function LoreDrawer({
  item,
  placeholder,
  hideFrame = false,
  live = 'off',
  hidden = false,
}: {
  item: Inspectable | null;
  placeholder: string;
  hideFrame?: boolean;
  live?: 'off' | 'polite';
  hidden?: boolean;
}) {
  return (
    <aside
      className={hideFrame ? 'lore-drawer lore-drawer-inline' : 'lore-drawer'}
      aria-label="Information"
      aria-live={live}
      data-lore-hidden={hidden ? 'true' : undefined}
      hidden={hidden}
      style={hidden ? { display: 'none' } : undefined}
    >
      {item ? (
        <>
          <div className="lore-head">
            {item.icon ? <Icon file={item.icon} label={item.name} size={40} /> : <span className="lore-ico-empty" aria-hidden="true" />}
            <h3>{item.name}</h3>
          </div>
          {item.description !== '' && <p className="lore-desc">{item.description}</p>}
          {item.lines.length > 0 && (
            <ul className="lore-lines">
              {item.lines.map((line, index) => (
                <li key={index}>{line}</li>
              ))}
            </ul>
          )}
          {item.wiki !== null && (
            <div className="lore-wiki">
              <a href={item.wiki} target="_blank" rel="noreferrer">
                Wiki
              </a>
            </div>
          )}
        </>
      ) : (
        <p className="lore-placeholder">{placeholder}</p>
      )}
    </aside>
  );
}
