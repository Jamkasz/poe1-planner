import { useEffect, useRef } from 'react';

type ToastProps = {
  message: string | null;
  tone: 'info' | 'error';
  onDone: () => void;
};

export default function Toast({ message, tone, onDone }: ToastProps) {
  const done = useRef(onDone);

  useEffect(() => {
    done.current = onDone;
  }, [onDone]);

  useEffect(() => {
    if (message === null) return;
    const timer = window.setTimeout(() => done.current(), 4000);
    return () => window.clearTimeout(timer);
  }, [message]);

  if (message === null) return null;

  return (
    <div className={`toast ${tone}`} role="status" aria-live="polite" aria-atomic="true">
      {message}
    </div>
  );
}
