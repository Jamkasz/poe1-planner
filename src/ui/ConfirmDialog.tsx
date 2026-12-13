import { useEffect, useRef } from 'react';

type ConfirmDialogProps = {
  open: boolean;
  title: string;
  body: string;
  /** A line under the body in smaller words, as on Reset character; nothing when left out. */
  reason?: string;
  confirmLabel: string;
  /** Where focus goes when this dialog closes, as a CSS selector for the page to look up again. */
  returnTo?: string;
  /** Where focus goes after a confirmed answer; `returnTo` covers Cancel and Escape. */
  confirmReturnTo?: string;
  onConfirm: () => void;
  onCancel: () => void;
};

/**
 * Focus on the element a selector names, looked up now so a page rebuilt since the dialog
 * opened still finds the new one. Nothing when the selector finds nothing in the page.
 */
function focusTarget(selector: string | undefined): void {
  if (!selector || typeof document === 'undefined') return;
  const target = document.querySelector<HTMLElement>(selector);
  if (target && target.isConnected) target.focus();
}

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
  returnTo,
  confirmReturnTo,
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
  // Which of the two selectors the closing answer uses: the confirm one only after a confirm.
  const afterConfirm = useRef(false);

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

  // After Cancel or confirm the dialog is gone; put focus back on the control that opened it, or on
  // the one `returnTo` names. The control is looked up again when it is needed, never stored: a
  // confirmed Randomize rebuilds nearly the whole page, so the button that had focus is a different
  // node afterwards, and a stored one would point at a node no longer in the page. The lookup runs
  // on each of the first frames after that, and once more 100 ms later, well after any rebuild.
  useEffect(() => {
    if (open || !returnFocus.current) return;
    returnFocus.current = false;
    const confirmed = afterConfirm.current;
    afterConfirm.current = false;
    const selector = confirmed ? (confirmReturnTo ?? returnTo) : returnTo;
    const stored = opener.current;
    opener.current = null;
    if (!selector && (!stored || !stored.isConnected)) return;
    const put = () => {
      if (selector) focusTarget(selector);
      else stored?.focus();
    };
    // The document outlives the dialog, so it is the one asked for the frame, not the dialog.
    const view = dialogRef.current?.ownerDocument.defaultView ?? (typeof window === 'undefined' ? null : window);
    if (!view || typeof view.requestAnimationFrame !== 'function') {
      put();
      return;
    }
    // Every frame, and a 100 ms timer as well: a browser that is busy with a large new page can
    // leave animation frames waiting, and focus must not be lost to that.
    const frames: number[] = [];
    let count = 0;
    const done = () => count >= 12;
    const step = () => {
      count += 1;
      put();
      if (!done()) frames.push(view.requestAnimationFrame(step));
    };
    frames.push(view.requestAnimationFrame(() => frames.push(view.requestAnimationFrame(step))));
    const timer = view.setTimeout(() => {
      count += 12;
      put();
    }, 100);
    return () => {
      frames.forEach((id) => view.cancelAnimationFrame(id));
      view.clearTimeout(timer);
    };
  }, [open, returnTo, confirmReturnTo]);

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
            // The page can be rebuilt by the answer and the browser then leaves focus on the body,
            // so the named control is put back by hand once the dialog has gone.
            returnFocus.current = true;
            afterConfirm.current = true;
            onConfirm();
          }}
        >
          {confirmLabel}
        </button>
      </div>
    </dialog>
  );
}
