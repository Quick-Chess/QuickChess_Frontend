/** The small controls next to the game's title: copy link, sound on/off, connection state. */
import { useState } from 'react';
import { canVibrate, vibrationSetting } from '../../../shared/lib/feedback.ts';
import { setMuted, useMuted } from '../../../shared/lib/sounds.ts';
import type { ConnectionStatus } from '../socket/useGameSocket.ts';
import { Badge, Button, Input, Spinner } from '../../../shared/ui/index.ts';

export function SoundToggle() {
  const muted = useMuted();
  return (
    <Button
      size="sm"
      onClick={() => setMuted(!muted)}
      title={muted ? 'Turn sounds on' : 'Turn sounds off'}
      aria-pressed={!muted}
    >
      {muted ? '🔇 Sound off' : '🔊 Sound on'}
    </Button>
  );
}

/** Vibration on/off (#73). Only on devices that can vibrate (the Android app and browsers). */
export function VibrationToggle() {
  const on = vibrationSetting.use();
  if (!canVibrate()) return null;
  return (
    <Button
      size="sm"
      onClick={() => vibrationSetting.set(!on)}
      title={on ? 'Turn vibration off' : 'Turn vibration on'}
      aria-pressed={on}
    >
      {on ? '📳 Vibration on' : '📴 Vibration off'}
    </Button>
  );
}

/** Only while connecting or reconnecting; a connection that ended for good says so elsewhere. */
export function ConnectionBadge({ status }: { status: ConnectionStatus }) {
  if (status !== 'connecting' && status !== 'reconnecting') return null;
  return (
    <Badge tone="accent" className="inline-flex items-center gap-1.5 font-normal">
      <Spinner className="size-3 border" />
      {status === 'connecting' ? 'Connecting…' : 'Connection lost. Reconnecting…'}
    </Badge>
  );
}

/**
 * Copies the game link (or `url`: a public replay's link, #182). Without clipboard access (plain
 * http, or the browser refused), the link is shown selected in a box instead, to copy by hand.
 */
export function CopyLinkButton(props: { url?: string; label?: string; copiedLabel?: string }) {
  const { label = 'Copy link', copiedLabel = 'Link copied' } = props;
  const url = props.url ?? window.location.href;
  const [copied, setCopied] = useState(false);
  const [showLink, setShowLink] = useState(false);

  async function copy() {
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setShowLink(true); // navigator.clipboard missing → TypeError; refused → rejected promise
    }
  }

  if (showLink) {
    return (
      <Input
        readOnly
        aria-label="Game link"
        value={url}
        ref={(input) => input?.select()}
        onFocus={(event) => event.currentTarget.select()}
        className="px-2 py-1 text-sm"
      />
    );
  }

  return (
    <Button size="sm" onClick={() => void copy()}>
      {copied ? copiedLabel : label}
    </Button>
  );
}
