// @vitest-environment jsdom
import { render, screen } from '@testing-library/react';
import { describe, expect, test } from 'vitest';
import { DATA } from '../data';
import DetailPanel from './DetailPanel';

describe('DetailPanel', () => {
  test('the backgrounds with no emblem (Midwife, Trapper) show a bare slot, not a placeholder', () => {
    for (const name of ['Midwife', 'Trapper']) {
      const background = DATA.backgrounds.find((entry) => entry.name === name);
      expect(background, name).toBeDefined();
      expect(background?.icon).toBe('');

      const { container } = render(
        <DetailPanel
          item={{
            icon: background?.icon ?? '',
            name,
            lines: [],
            description: background?.description ?? '',
            wiki: null,
          }}
        />,
      );

      expect(screen.getByRole('heading', { name })).toBeInTheDocument();
      expect(container.querySelector('.head .ico')).toHaveClass('ico-empty');
      expect(container.querySelector('.head img')).toBeNull();
      expect(container.querySelector('.glyph')).toBeNull();
      expect(container.querySelector('[data-fallback]')).toBeNull();
    }
  });
});
