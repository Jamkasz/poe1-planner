import { useEffect, useRef } from 'react';

type ToastProps = {
  message: string | null;
  tone: 'info' | 'error';
  onDone: () => void;
  /**
   * true for a message that explains the sheet itself, such as a link that could not be read:
   * it stays until the player closes it, because a timer can hide the only explanation.
   */
  sticky?: boolean;
};

export default function Toast({ message, tone, onDone, sticky = false }: ToastProps) {
  const done = useRef(onDone);

  useEffect(() => {
    done.current = onDone;
  }, [onDone]);

  useEffect(() => {
    if (message === null || sticky) return;
    const timer = window.setTimeout(() => done.current(), 4000);
    return () => window.clearTimeout(timer);
  }, [message, sticky]);

  if (message === null) return null;

  return (
    <div className={`toast ${tone}`} role="status" aria-live="polite" aria-atomic="true">
      <span className="toast-text">{message}</span>
      {sticky && (
        <button type="button" className="toast-close" onClick={() => done.current()}>
          Close
        </button>
      )}
    </div>
  );
}
