/** The small controls next to the game's title: copy link, sound on/off, connection state. */
import { useState } from 'react';
import { setMuted, useMuted } from '../sounds.ts';
import type { ConnectionStatus } from '../useGameSocket.ts';

export function SoundToggle() {
  const muted = useMuted();
  return (
    <button
      type="button"
      onClick={() => setMuted(!muted)}
      title={muted ? 'Turn sounds on' : 'Turn sounds off'}
      aria-pressed={!muted}
      className="rounded-md border border-stone-600 px-3 py-1 text-sm hover:bg-stone-800"
    >
      {muted ? '🔇 Sound off' : '🔊 Sound on'}
    </button>
  );
}

/** Only while connecting or reconnecting; a connection that ended for good says so elsewhere. */
export function ConnectionBadge({ status }: { status: ConnectionStatus }) {
  if (status !== 'connecting' && status !== 'reconnecting') return null;
  return (
    <span className="rounded bg-amber-500/20 px-2 py-0.5 text-xs text-amber-300">
      {status === 'connecting' ? 'Connecting…' : 'Connection lost. Reconnecting…'}
    </span>
  );
}

/**
 * Copies the game link. Without clipboard access (plain http, or the browser refused), the
 * link is shown selected in a box instead, to copy by hand.
 */
export function CopyLinkButton() {
  const [copied, setCopied] = useState(false);
  const [showLink, setShowLink] = useState(false);

  async function copy() {
    try {
      await navigator.clipboard.writeText(window.location.href);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setShowLink(true); // navigator.clipboard missing → TypeError; refused → rejected promise
    }
  }

  if (showLink) {
    return (
      <input
        readOnly
        aria-label="Game link"
        value={window.location.href}
        ref={(input) => input?.select()}
        onFocus={(event) => event.currentTarget.select()}
        className="w-full rounded-md border border-stone-600 bg-stone-800 px-2 py-1 text-sm"
      />
    );
  }

  return (
    <button
      type="button"
      onClick={() => void copy()}
      className="rounded-md border border-stone-600 px-3 py-1 text-sm hover:bg-stone-800"
    >
      {copied ? 'Link copied' : 'Copy link'}
    </button>
  );
}
