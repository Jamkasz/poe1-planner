import { useRef, useState } from 'react';
import { encodeBuild } from '../rules/codec';
import type { Build, Character } from '../rules/build';
import { hasChoices } from '../rules/choices';
import ConfirmDialog from './ConfirmDialog';
import CopyLinkDialog from './CopyLinkDialog';
import Toast from './Toast';

type HeaderProps = {
  build: Build;
  onReset: () => void;
  onMode: (mode: 'single' | 'party') => void;
  /** Clears the whole party and returns the app to a fresh single-mode Watcher. */
  onResetParty: () => void;
  /** Whether the random fill can run at all; pressing the button is the only way to know. */
  canRandomize: boolean;
  /** Fills the character on the page with a random build; throws on the rare case it cannot. */
  onRandomize: () => void;
  /** The character on the page, for the dialog's words and whether it has a choice to lose. */
  activeCharacter: Character;
};

type Notice = { message: string; tone: 'info' | 'error' };

/** The dialog's words, exactly as the design page gives them. */
const RANDOM_BODY =
  'Every choice for this character will be replaced by a random one: race, culture, background, class, attributes, all sixteen levels and skills. The name stays.';

function companionRandomBody(name: string): string {
  return `${name}'s race, culture, class and attributes stay as they are. Every level after the first gets random picks, and the level 1 picks stay. The name stays.`;
}

/**
 * The title and the build's actions, left to right from making a build to keeping it to throwing it
 * away: Randomize makes, Copy link keeps, the two resets throw away.
 */
export default function Header({
  build,
  onReset,
  onMode,
  onResetParty,
  canRandomize,
  onRandomize,
  activeCharacter,
}: HeaderProps) {
  const [notice, setNotice] = useState<Notice | null>(null);
  const [manualLink, setManualLink] = useState<string | null>(null);
  const [asking, setAsking] = useState(false);
  const [askingParty, setAskingParty] = useState(false);
  const [askingRandom, setAskingRandom] = useState(false);
  // The dialogs unmount on their own confirm, so a button gets focus back by hand afterwards.
  const partyRef = useRef<HTMLButtonElement>(null);
  const randomRef = useRef<HTMLButtonElement>(null);
  const singleRef = useRef<HTMLButtonElement>(null);
  const resetRef = useRef<HTMLButtonElement>(null);
  // Where each confirm sends focus afterwards, looked up again once the page has settled: a random
  // fill rebuilds the header button itself, so a stored one would be a node no longer in the page.
  const RANDOM_TARGET = '[data-focus="randomize"]';
  const RESET_TARGET = '[data-focus="reset-character"]';
  const PARTY_TARGET = '[data-focus="mode-single"]';

  // The toast comes after the fill, never before a question that is still open.
  const randomizeNow = () => {
    try {
      onRandomize();
    } catch {
      // Everything is local, but a bad round must not leave a dead button.
      setNotice({ message: 'That did not work. Try again.', tone: 'error' });
      return;
    }
    setNotice({ message: 'Random build made.', tone: 'info' });
  };

  const startRandomize = () => {
    if (!canRandomize) {
      setNotice({ message: 'That did not work. Try again.', tone: 'error' });
      return;
    }
    if (hasChoices(activeCharacter)) setAskingRandom(true);
    else randomizeNow();
  };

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
              ref={singleRef}
              type="button"
              data-focus="mode-single"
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
          <button ref={randomRef} type="button" data-focus="randomize" onClick={startRandomize}>
            Randomize
          </button>
          <button type="button" onClick={() => void copyLink()}>
            Copy link
          </button>
          <button ref={resetRef} type="button" data-focus="reset-character" onClick={() => setAsking(true)}>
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
        returnTo={RESET_TARGET}
        confirmReturnTo={RESET_TARGET}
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
        returnTo={PARTY_TARGET}
        confirmReturnTo={PARTY_TARGET}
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

      <ConfirmDialog
        open={askingRandom}
        title="Randomize this character?"
        body={activeCharacter.kind === 'companion' ? companionRandomBody(activeCharacter.name) : RANDOM_BODY}
        confirmLabel="Randomize"
        returnTo={RANDOM_TARGET}
        confirmReturnTo={RANDOM_TARGET}
        onConfirm={() => {
          // The dialog closes first, so the toast never shows while the question is still open.
          setAskingRandom(false);
          randomizeNow();
        }}
        onCancel={() => {
          setAskingRandom(false);
          randomRef.current?.focus();
        }}
      />
    </>
  );
}
