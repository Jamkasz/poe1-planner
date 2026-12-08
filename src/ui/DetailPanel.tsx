import Icon from './Icon';
import type { Inspectable } from './App';

type DetailPanelProps = {
  item: Inspectable | null;
};

export default function DetailPanel({ item }: DetailPanelProps) {
  return (
    <section className="parchment detail" aria-live="polite" aria-label="Details">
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
