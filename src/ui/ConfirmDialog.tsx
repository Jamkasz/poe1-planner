import { useEffect, useRef } from 'react';

type ConfirmDialogProps = {
  open: boolean;
  title: string;
  body: string;
  /** A line under the body in smaller words, as on Reset character; nothing when left out. */
  reason?: string;
  confirmLabel: string;
  onConfirm: () => void;
  onCancel: () => void;
};

/**
 * A question with two answers, Cancel first and focused. While closed nothing is in the page, so
 * its words never confuse a screen reader and its buttons are never reachable by Tab.
 */
export default function ConfirmDialog({
  open,
  title,
  body,
  reason,
  confirmLabel,
  onConfirm,
  onCancel,
}: ConfirmDialogProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const cancelRef = useRef<HTMLButtonElement>(null);
  // The control that had focus when the dialog opened. showModal() forgets it when the dialog is
  // opened from an effect, a moment after the click already moved focus to the body.
  const opener = useRef<HTMLElement | null>(null);
  // Cancel or confirm ran and focus should go back once the dialog has left the page.
  const returnFocus = useRef(false);

  useEffect(() => {
    if (!open) return;
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (!dialog.open) {
      if (typeof dialog.showModal === 'function') {
        try {
          // jsdom has no showModal, so the tests must see the opener remembered before the call.
          opener.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
          dialog.showModal();
        } catch {
          // jsdom and other DOM implementations without modal support still need the content
          // visible for tests, so fall back to the open attribute.
          dialog.setAttribute('open', '');
        }
      } else {
        // No modal support: remember the opener by hand, as showModal would.
        opener.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
        dialog.setAttribute('open', '');
      }
    }
    cancelRef.current?.focus();
  }, [open]);

  // After Cancel or confirm the dialog is gone; put focus back on the control that opened it. A
  // real browser's own close step (Escape, or the confirm closing it) restores that mostly by
  // itself, and a confirm that removes the dialog while it is open leaves focus on the page body,
  // so the second frame after it has gone is the safe moment. When the opener is no longer in the
  // page, the change on confirm removed it on purpose: whoever made that change owns where focus
  // goes next (a confirmed Reset party sends it to the Single button), and this path stays out.
  useEffect(() => {
    if (open || !returnFocus.current) return;
    returnFocus.current = false;
    const target = opener.current;
    opener.current = null;
    if (!target || !target.isConnected) return;
    // The document outlives the dialog, so it is the one asked for the frame, not the dialog.
    const view = dialogRef.current?.ownerDocument.defaultView ?? (typeof window === 'undefined' ? null : window);
    let second = 0;
    let first = 0;
    if (view && typeof view.requestAnimationFrame === 'function') {
      first = view.requestAnimationFrame(() => {
        second = view.requestAnimationFrame(() => target?.focus());
      });
    } else {
      target?.focus();
    }
    return () => {
      if (view && first) {
        view.cancelAnimationFrame(first);
        if (second) view.cancelAnimationFrame(second);
      }
    };
  }, [open]);

  if (!open) return null;

  return (
    <dialog
      ref={dialogRef}
      className="confirm"
      aria-labelledby="confirm-title"
      onCancel={(event) => {
        event.preventDefault();
        returnFocus.current = true;
        onCancel();
      }}
    >
      <h2 id="confirm-title">{title}</h2>
      <p>{body}</p>
      {reason ? <p>{reason}</p> : null}
      <div className="confirm-actions">
        <button
          ref={cancelRef}
          type="button"
          onClick={() => {
            returnFocus.current = true;
            onCancel();
          }}
        >
          Cancel
        </button>
        <button
          type="button"
          onClick={() => {
            // showModal() hands focus back to the page body itself on close, so the opener is put
            // back by hand once the dialog has gone, unless the confirm removed it.
            returnFocus.current = true;
            onConfirm();
          }}
        >
          {confirmLabel}
        </button>
      </div>
    </dialog>
  );
}
