import { useRef, useState } from 'react';
import { encodeBuild } from '../rules/codec';
import type { Build } from '../rules/build';
import ConfirmDialog from './ConfirmDialog';
import CopyLinkDialog from './CopyLinkDialog';
import Toast from './Toast';

type HeaderProps = {
  build: Build;
  onReset: () => void;
  onMode: (mode: 'single' | 'party') => void;
  /** Clears the whole party and returns the app to a fresh single-mode Watcher. */
  onResetParty: () => void;
};

type Notice = { message: string; tone: 'info' | 'error' };

/**
 * The title and the build's two actions. Copy link is the everyday one, so it comes first; reset
 * is the dangerous one, so it asks first.
 */
export default function Header({ build, onReset, onMode, onResetParty }: HeaderProps) {
  const [notice, setNotice] = useState<Notice | null>(null);
  const [manualLink, setManualLink] = useState<string | null>(null);
  const [asking, setAsking] = useState(false);
  const [askingParty, setAskingParty] = useState(false);
  // The dialog unmounts on its own confirm, so the button gets focus back by hand afterwards.
  const partyRef = useRef<HTMLButtonElement>(null);

  const copyLink = async () => {
    let link: string;
    try {
      const encoded = await encodeBuild(build);
      link = `${location.origin}${location.pathname}#b=${encoded}`;
    } catch {
      // Encoding a build never fails on its own data, but a bad browser must not leave a dead button.
      setNotice({ message: 'The link could not be made. Try again.', tone: 'error' });
      return;
    }
    try {
      await navigator.clipboard.writeText(link);
      setNotice({ message: 'Link copied to clipboard.', tone: 'info' });
    } catch {
      // The browser would not copy for us, so the player copies it from the field instead.
      setManualLink(link);
    }
  };

  return (
    <>
      <header>
        <h1>Pillars of Eternity Build Planner</h1>
        <div className="actions">
          <div className="mode" role="group" aria-label="Mode">
            <button
              type="button"
              aria-pressed={build.mode === 'single'}
              onClick={() => onMode('single')}
            >
              Single
            </button>
            <button
              type="button"
              aria-pressed={build.mode === 'party'}
              onClick={() => onMode('party')}
            >
              Party
            </button>
          </div>
          <button type="button" onClick={() => void copyLink()}>
            Copy link
          </button>
          <button type="button" onClick={() => setAsking(true)}>
            Reset character
          </button>
          {build.mode === 'party' && (
            <button ref={partyRef} type="button" onClick={() => setAskingParty(true)}>
              Reset party
            </button>
          )}
        </div>
      </header>

      <Toast message={notice?.message ?? null} tone={notice?.tone ?? 'info'} onDone={() => setNotice(null)} />

      <CopyLinkDialog open={manualLink !== null} link={manualLink ?? ''} onClose={() => setManualLink(null)} />

      <ConfirmDialog
        open={asking}
        title="Reset this character?"
        body="Every ability, talent, skill and note for this character will be cleared."
        confirmLabel="Reset"
        onConfirm={() => {
          setAsking(false);
          onReset();
        }}
        onCancel={() => setAsking(false)}
      />

      <ConfirmDialog
        open={askingParty}
        title="Reset the whole party?"
        body="Every character in all six slots will be cleared, and the Watcher will start again. The share link stays the same."
        confirmLabel="Reset party"
        onConfirm={() => {
          setAskingParty(false);
          onResetParty();
          setNotice({ message: 'Party reset.', tone: 'info' });
        }}
        onCancel={() => {
          setAskingParty(false);
          partyRef.current?.focus();
        }}
      />
    </>
  );
}
