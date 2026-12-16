import Icon from './Icon';
import type { Inspectable } from './App';

type DetailPanelProps = {
  item: Inspectable | null;
  /** False for pointer-only movement, to avoid screen-reader chatter. */
  announce?: boolean;
};

export default function DetailPanel({ item, announce = true }: DetailPanelProps) {
  return (
    <section className="parchment detail" aria-live={announce ? 'polite' : 'off'} aria-label="Details">
      {item ? (
        <>
          <div className="head">
            <Icon file={item.icon} label={item.name} size={40} />
            <h2>{item.name}</h2>
          </div>
          {item.description !== '' && <p className="desc">{item.description}</p>}
          {item.lines.length > 0 && (
            <ul>
              {item.lines.map((line, index) => (
                <li key={index}>{line}</li>
              ))}
            </ul>
          )}
          {item.wiki !== null && (
            <div className="wiki">
              <a href={item.wiki} target="_blank" rel="noreferrer">
                Wiki
              </a>
            </div>
          )}
        </>
      ) : (
        <p>Hover or focus an entry to see its details.</p>
      )}
    </section>
  );
}
