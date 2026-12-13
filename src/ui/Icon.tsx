import { useState } from 'react';

type IconProps = {
  file: string;
  label: string;
  /** 52 is the equipment slot's icon square. */
  size: 40 | 24 | 52;
  picked?: boolean;
};

export default function Icon({ file, label, size, picked = false }: IconProps) {
  const [failedFile, setFailedFile] = useState<string | null>(null);
  const className = ['ico', picked ? 'picked' : '', `ico-${size}`].filter(Boolean).join(' ');

  // A real name with no file (culture, background) keeps its slot but draws nothing, so rows stay
  // lined up with race and class ones without an empty frame or diamond.
  if (file === '') return <span className={className + ' ico-empty'} aria-hidden="true" data-empty="" />;

  if (failedFile === file) {
    return (
      <span className={className} role="img" aria-label={label} data-fallback="">
        <span className="glyph" aria-hidden="true" />
      </span>
    );
  }

  return (
    <span className={className}>
      <img loading="lazy" alt={label} src={'./icons/' + file} onError={() => setFailedFile(file)} />
    </span>
  );
}
