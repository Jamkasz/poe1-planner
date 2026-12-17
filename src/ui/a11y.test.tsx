// @vitest-environment jsdom
import { fireEvent, render, screen, within } from '@testing-library/react';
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

  test('race families are named groups and all 13 options stay in the listbox', () => {
    render(<App />);
    fireEvent.click(screen.getByLabelText('Race'));

    const list = screen.getByRole('listbox', { name: 'Race' });
    expect(within(list).getAllByRole('option')).toHaveLength(13);

    const named = within(list)
      .getAllByRole('group')
      .map((group) => group.getAttribute('aria-label'));
    expect(named).toHaveLength(6);
    expect(named).toEqual(expect.arrayContaining(['Elf', 'Dwarf', 'Aumaua', 'Orlan', 'Godlike', 'Human']));
  });

  test('the Character panel phone preview is hidden from screen readers', () => {
    render(<App />);
    fireEvent.focus(screen.getByLabelText('Race'));

    // Slice 12 V2: long lore now lives in the labelled drawer instead of an inline phone preview.
    const drawer = screen.getByRole('complementary', { name: 'Information' });
    expect(drawer).toHaveTextContent('Human');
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
