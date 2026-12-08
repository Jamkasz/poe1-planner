import { useState } from 'react';

type IconProps = {
  file: string;
  label: string;
  size: 40 | 24;
  picked?: boolean;
};

export default function Icon({ file, label, size, picked = false }: IconProps) {
  const [failedFile, setFailedFile] = useState<string | null>(null);
  const showFallback = file === '' || failedFile === file;
  const className = ['ico', picked ? 'picked' : '', `ico-${size}`].filter(Boolean).join(' ');

  if (showFallback) {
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
