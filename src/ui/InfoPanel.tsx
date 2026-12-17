import { useEffect, useRef, useState } from 'react';
import type { Inspectable, InspectSource } from './App';
import Icon from './Icon';

export type InspectKind = 'short' | 'long';

export type InspectRequest = {
  item: Inspectable | null;
  kind: InspectKind;
  source: InspectSource;
  /** True when the user clicked/tapped a long-lore entry (pins it). */
  pin?: boolean;
  /** The row element to anchor a short card to. */
  anchor?: HTMLElement | null;
};

export type OnInspect = (request: InspectRequest) => void;

function clamp(n: number, min: number, max: number) {
  return Math.max(min, Math.min(max, n));
}

type ShortCardProps = {
  item: Inspectable | null;
  anchor: HTMLElement | null;
  open: boolean;
  source?: InspectSource;
  onCardEnter: () => void;
  onCardLeave: () => void;
  onClose: () => void;
};

export function ShortCard({ item, anchor, open, source = 'pointer', onCardEnter, onCardLeave, onClose }: ShortCardProps) {
  const ref = useRef<HTMLDivElement>(null);
  const [style, setStyle] = useState<React.CSSProperties>({});

  useEffect(() => {
    if (!open || !item || !anchor) return;
    const place = () => {
      const a = anchor.getBoundingClientRect();
      const card = ref.current;
      const vw = window.innerWidth;
      const vh = window.innerHeight;
      const phone = vw <= 720;
      const margin = 8;
      const cardW = card ? Math.min(card.offsetWidth || 340, vw - margin * 2) : 340;
      const cardH = card ? card.offsetHeight : 200;
      if (phone) {
        const left = clamp(a.left, margin, Math.max(margin, vw - margin - cardW));
        let top = a.bottom + 8;
        if (top + cardH > vh - margin && a.top - 8 - cardH >= margin) {
          top = a.top - 8 - cardH;
        }
        top = clamp(top, margin, Math.max(margin, vh - margin - cardH));
        setStyle({ position: 'fixed', left, top, width: cardW, maxWidth: vw - margin * 2, maxHeight: 'min(50vh, 420px)' });
        requestAnimationFrame(() => {
          const c = ref.current;
          if (!c) return;
          const r = c.getBoundingClientRect();
          if (r.bottom > vh - margin) {
            window.scrollBy({ top: Math.min(r.bottom - (vh - margin), r.top - margin), behavior: 'smooth' });
          } else if (r.top < margin) {
            window.scrollBy({ top: r.top - margin, behavior: 'smooth' });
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
        left = clamp(a.left, margin, Math.max(margin, vw - margin - cardW));
        top = a.bottom + 8;
        if (top + cardH > vh - margin && a.top - 8 - cardH >= margin) top = a.top - 8 - cardH;
      }
      top = clamp(top, margin, Math.max(margin, vh - margin - cardH));
      setStyle({ position: 'fixed', left, top, width: Math.min(360, vw - margin * 2), maxHeight: 'min(420px, 70vh)', overflowY: 'auto' });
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

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        onClose();
      }
    };
    const onDown = (e: PointerEvent) => {
      const t = e.target as Node;
      if (ref.current?.contains(t)) return;
      if (anchor && anchor.contains(t)) return;
      onClose();
    };
    document.addEventListener('keydown', onKey);
    document.addEventListener('pointerdown', onDown);
    return () => {
      document.removeEventListener('keydown', onKey);
      document.removeEventListener('pointerdown', onDown);
    };
  }, [open, anchor, onClose]);

  if (!open || !item) return null;
  return (
    <div
      ref={ref}
      className="info-card"
      role="region"
      aria-label="Stat details"
      aria-live={source === 'pointer' ? 'off' : 'polite'}
      style={style}
      onPointerEnter={onCardEnter}
      onPointerLeave={onCardLeave}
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
}: {
  item: Inspectable | null;
  placeholder: string;
  hideFrame?: boolean;
  live?: 'off' | 'polite';
}) {
  return (
    <aside
      className={hideFrame ? 'lore-drawer lore-drawer-inline' : 'lore-drawer'}
      aria-label="Information"
      aria-live={live}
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
