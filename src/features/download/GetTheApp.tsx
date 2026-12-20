/**
 * "Get the Android app" (GitHub issue #78), only for logged-in players in a browser on an Android
 * phone: never inside the app, never on iPhone or a computer.
 *
 * - `GetTheAppLink`: the header link to /download.
 * - `GetTheAppBanner`: a one-time banner; closing it (or following it) hides it for good on this
 *   device.
 */
import { useState } from 'react';
import { Link } from 'react-router';
import { isAndroidBrowser } from '../../shared/lib/platform.ts';
import { Button } from '../../shared/ui/index.ts';

const DISMISSED_KEY = 'quickchess.getTheAppDismissed';

function wasDismissed(): boolean {
  try {
    return localStorage.getItem(DISMISSED_KEY) === '1';
  } catch {
    return false;
  }
}

function remember() {
  try {
    localStorage.setItem(DISMISSED_KEY, '1');
  } catch {
    // storage disabled: it shows again next time
  }
}

export function GetTheAppLink({ className }: { className?: string }) {
  if (!isAndroidBrowser()) return null;
  return (
    <Link to="/download" className={className}>
      Get the app
    </Link>
  );
}

export function GetTheAppBanner() {
  const [hidden, setHidden] = useState(wasDismissed);
  if (hidden || !isAndroidBrowser()) return null;
  const close = () => {
    remember();
    setHidden(true);
  };
  return (
    <aside
      aria-label="Get the Android app"
      className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-line-strong bg-panel px-4 py-3 text-sm"
    >
      <span>
        <strong>QuickChess for Android</strong>: faster to open, vibrates on moves, keeps you logged
        in.
      </span>
      <span className="flex gap-2">
        <Button size="sm" variant="ghost" onClick={close}>
          Not now
        </Button>
        <Link
          to="/download"
          onClick={remember}
          className="rounded-control bg-accent px-3 py-1.5 font-semibold text-on-accent hover:bg-accent-strong"
        >
          Get the app
        </Link>
      </span>
    </aside>
  );
}
