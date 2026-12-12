// @vitest-environment jsdom
import { fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, test, vi } from 'vitest';
import Icon from './Icon';
import Stepper from './Stepper';
import ConfirmDialog from './ConfirmDialog';
import Toast from './Toast';

describe('Icon', () => {
  test('shows the fallback glyph after the image errors', () => {
    render(<Icon file="does-not-exist.png" label="Missing icon" size={40} />);

    const img = screen.getByRole('img', { name: 'Missing icon' });
    fireEvent.error(img);

    const fallback = screen.getByRole('img', { name: 'Missing icon' });
    expect(fallback).toHaveAttribute('data-fallback');
  });

  test('an empty file renders a bare slot, with no image and no placeholder', () => {
    const { container } = render(<Icon file="" label="Aedyr" size={40} />);

    expect(screen.queryByRole('img')).not.toBeInTheDocument();
    expect(container.querySelector('img')).toBeNull();
    expect(container.querySelector('.glyph')).toBeNull();
    expect(container.querySelector('[data-fallback]')).toBeNull();
    const slot = container.querySelector('.ico');
    expect(slot).toHaveClass('ico-40', 'ico-empty');
    expect(slot).toHaveAttribute('data-empty');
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

describe('ConfirmDialog', () => {
  test('calls onConfirm and onCancel', () => {
    const showModal = vi.fn(function (this: HTMLDialogElement) {
      this.open = true;
    });
    const close = vi.fn(function (this: HTMLDialogElement) {
      this.open = false;
    });
    Object.defineProperty(HTMLDialogElement.prototype, 'showModal', {
      configurable: true,
      value: showModal,
    });
    Object.defineProperty(HTMLDialogElement.prototype, 'close', {
      configurable: true,
      value: close,
    });

    const onConfirm = vi.fn();
    const onCancel = vi.fn();
    const { rerender } = render(
      <ConfirmDialog
        open={false}
        title="Change class?"
        body="This removes every ability and talent you picked for this character."
        confirmLabel="Change class"
        onConfirm={onConfirm}
        onCancel={onCancel}
      />,
    );

    rerender(
      <ConfirmDialog
        open
        title="Change class?"
        body="This removes every ability and talent you picked for this character."
        confirmLabel="Change class"
        onConfirm={onConfirm}
        onCancel={onCancel}
      />,
    );

    expect(showModal).toHaveBeenCalled();
    expect(screen.getByRole('button', { name: 'Cancel' })).toHaveFocus();
    fireEvent.click(screen.getByRole('button', { name: 'Change class' }));
    expect(onConfirm).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(onCancel).toHaveBeenCalledTimes(1);
  });
});

describe('Toast', () => {
  test('renders the message with role status', () => {
    render(
      <Toast
        message="Removed: Level 2 Greater Lay on Hands"
        tone="info"
        onDone={() => {}}
      />,
    );

    expect(screen.getByRole('status')).toHaveTextContent(
      'Removed: Level 2 Greater Lay on Hands',
    );
  });
});
