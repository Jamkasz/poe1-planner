import { useEffect, useRef } from 'react';

type CopyLinkDialogProps = {
  open: boolean;
  link: string;
  onClose: () => void;
};

/**
 * The fallback when the browser will not copy on its own: the link sits in a read-only field,
 * selected so it can be copied by hand, with one way out.
 */
export default function CopyLinkDialog({ open, link, onClose }: CopyLinkDialogProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const fieldRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!open) return;
    const dialog = dialogRef.current;
    if (dialog && !dialog.open) {
      if (typeof dialog.showModal === 'function') {
        try {
          dialog.showModal();
        } catch {
          // jsdom and other DOM implementations without modal support still need the content
          // visible for tests, so fall back to the open attribute.
          dialog.setAttribute('open', '');
        }
      } else {
        dialog.setAttribute('open', '');
      }
    }
    const field = fieldRef.current;
    if (field) {
      field.focus();
      field.select();
      field.scrollLeft = 0;
    }
  }, [open, link]);

  if (!open) return null;

  return (
    <dialog
      ref={dialogRef}
      className="confirm copy-link"
      aria-labelledby="copy-link-title"
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
    >
      <h2 id="copy-link-title">Copy this link</h2>
      <p>Your browser would not copy it for you. Select the link and copy it yourself.</p>
      <input
        ref={fieldRef}
        className="link-field"
        aria-label="Build link"
        value={link}
        readOnly
        onFocus={(event) => event.currentTarget.select()}
      />
      <div className="confirm-actions">
        <button type="button" onClick={onClose}>
          Close
        </button>
      </div>
    </dialog>
  );
}
