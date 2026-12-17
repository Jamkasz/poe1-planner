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
  onCardEnter: () => void;
  onCardLeave: () => void;
  onBlur: (event: React.FocusEvent<HTMLElement>) => void;
};

export function ShortCard({ item, anchor, open, source = 'pointer', onCardEnter, onCardLeave, onBlur }: ShortCardProps) {
  const ref = useRef<HTMLDivElement>(null);
  const [style, setStyle] = useState<React.CSSProperties>({});

  useEffect(() => {
    if (!open || !item || !anchor) return;
    const place = () => {
      const a = anchor.getBoundingClientRect();
      const card = ref.current;
      const vw = document.documentElement.clientWidth || window.innerWidth;
      const vh = window.innerHeight;
      const phone = phoneMedia().matches || (vw <= 720 && typeof window.matchMedia !== 'function');
      const margin = 8;
      const width = Math.max(180, Math.min(352, vw - margin * 2));
      const cardW = width;
      const cardH = card ? Math.min(card.offsetHeight, 420) : 200;
      if (phone) {
        // The card is fixed to the viewport, so it stays just below the tapped row as the page scrolls.
        const left = clamp(a.left, margin, Math.max(margin, vw - margin - cardW));
        let top = a.bottom + 8;
        const safeTop = margin;
        const safeBottom = vh - margin;
        if (top + cardH > safeBottom) {
          const availableBelow = safeBottom - top;
          const availableAbove = a.top - 8 - safeTop;
          if (availableBelow < cardH && availableAbove > availableBelow) top = Math.max(safeTop, a.top - 8 - cardH);
          else top = Math.max(safeTop, safeBottom - cardH);
        }
        if (top < safeTop) top = safeTop;
        setStyle({ position: 'fixed', left, top, width: cardW, maxWidth: `calc(100vw - ${margin * 2}px)`, maxHeight: 'min(50vh, 420px)', zIndex: 40 });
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
      const preferRight = a.right + 16 + cardW <= vw - margin;
      const preferLeft = a.left - 16 - cardW >= margin;
      let left: number;
      let top: number;
      if (preferRight) {
        left = a.right + 16;
        top = a.top;
      } else if (preferLeft) {
        left = a.left - 16 - cardW;
        top = a.top;
      } else {
        left = a.left;
        top = a.bottom + 8;
        if (top + cardH > vh - margin && a.top - 8 - cardH >= margin) top = a.top - 8 - cardH;
      }
      left = clamp(left, margin, Math.max(margin, vw - margin - cardW));
      top = clamp(top, margin, Math.max(margin, vh - margin - cardH));
      setStyle({ position: 'fixed', left, top, width: cardW, maxWidth: `calc(100vw - ${margin * 2}px)`, maxHeight: 'min(420px, 70vh)', overflowY: 'auto', zIndex: 40 });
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
  }, [open, item, anchor]);

  if (!open || !item) return null;
  return (
    <div
      ref={ref}
      className="info-card"
      role="region"
      aria-label="Stat details"
      aria-live={source === 'pointer' ? 'off' : 'polite'}
      tabIndex={-1}
      style={style}
      onMouseEnter={onCardEnter}
      onMouseLeave={onCardLeave}
      onBlur={onBlur}
    >
      <h3>{item.name}</h3>
      {item.description !== '' && <p className="info-card-desc">{item.description}</p>}
      {item.lines.length > 0 && (
        <ul className="info-card-lines">
          {item.lines.map((line, i) => (
            <li key={i}>{line}</li>
          ))}
        </ul>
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
