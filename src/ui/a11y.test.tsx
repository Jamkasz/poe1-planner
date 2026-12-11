// @vitest-environment jsdom
import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, test } from 'vitest';
import App from './App';

describe('accessibility', () => {
  test('every button, select, input and textarea has an accessible name', () => {
    render(<App />);

    const controls = [
      ...screen.queryAllByRole('button'),
      ...screen.queryAllByRole('combobox'),
      ...screen.queryAllByRole('textbox'),
    ];

    expect(controls.length).toBeGreaterThan(0);
    for (const control of controls) expect(control).toHaveAccessibleName();
  });

  test('the four character fields are named buttons, not hidden native selects', () => {
    render(<App />);

    for (const label of ['Race', 'Culture', 'Background', 'Class']) {
      const field = screen.getByLabelText(label);
      expect(field.tagName).toBe('BUTTON');
      expect(field).toHaveAccessibleName(label);
      expect(field).toHaveAttribute('aria-haspopup', 'listbox');
      expect(field).toHaveAttribute('role', 'combobox');
    }
  });

  test('every img has alt text', () => {
    render(<App />);

    // Force an icon into the detail panel and the phone-only block.
    fireEvent.focus(screen.getByLabelText('Race'));

    const images = screen.getAllByRole('img');
    expect(images.length).toBeGreaterThan(0);
    for (const image of images) expect(image).toHaveAccessibleName();

    for (const image of Array.from(document.querySelectorAll('img'))) {
      expect(image.getAttribute('alt')).not.toBeNull();
    }
  });
});
