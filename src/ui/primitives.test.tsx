// @vitest-environment jsdom
import { fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, test, vi } from 'vitest';
import Icon from './Icon';
import Stepper from './Stepper';

describe('Icon', () => {
  test('shows the fallback glyph after the image errors', () => {
    render(<Icon file="does-not-exist.png" label="Missing icon" size={40} />);

    const img = screen.getByRole('img', { name: 'Missing icon' });
    fireEvent.error(img);

    const fallback = screen.getByRole('img', { name: 'Missing icon' });
    expect(fallback).toHaveAttribute('data-fallback');
  });
});

describe('Stepper', () => {
  test('disables the decrease button when canDec is false and calls onChange(1) on increase', async () => {
    const onChange = vi.fn();
    const user = userEvent.setup();

    render(<Stepper value={5} onChange={onChange} canDec={false} canInc label="MIG" />);

    expect(screen.getByRole('button', { name: 'Decrease MIG' })).toBeDisabled();

    await user.click(screen.getByRole('button', { name: 'Increase MIG' }));

    expect(onChange).toHaveBeenCalledWith(1);
  });
});
