/**
 * What the website adds for the Home Screen app (GitHub issue #68). Nothing inside the Android app.
 *
 * - Registers the service worker; when a new build is ready: "Update available → Reload". Hidden
 *   on a game's page, so nothing interrupts a game; it appears once the player leaves it.
 * - iPhone and iPad Safari (not yet installed): a banner with the Add to Home Screen steps, at most
 *   once a week.
 * - Installed (standalone): links to other sites open in the browser, not inside the app.
 */
import { useEffect, useState, useSyncExternalStore } from 'react';
import { useLocation } from 'react-router';
import { isIosBrowser, isNativeApp, isStandalonePwa } from '../../shared/lib/platform.ts';
import { Button } from '../../shared/ui/index.ts';
import { applyUpdate, onUpdateReady, registerServiceWorker, updateReady } from './serviceWorker.ts';

const IOS_BANNER_KEY = 'quickchess.iosInstallShownAt';
export const IOS_BANNER_EVERY_MS = 7 * 24 * 60 * 60 * 1000;

export function PwaShell() {
  const native = isNativeApp();
  const onGamePage = useLocation().pathname.startsWith('/game/');
  const ready = useSyncExternalStore(onUpdateReady, updateReady, () => false);

  useEffect(() => {
    if (native) return;
    void registerServiceWorker().catch(() => {});
  }, [native]);

  useEffect(() => {
    if (native || !isStandalonePwa()) return;
    const onClick = (event: MouseEvent) => {
      if (event.defaultPrevented || event.button !== 0) return;
      const link = (event.target as Element | null)?.closest?.('a[href]');
      if (!(link instanceof HTMLAnchorElement)) return;
      const url = new URL(link.href, window.location.href);
      if (url.origin === window.location.origin) return;
      event.preventDefault();
      window.open(url.href, '_blank', 'noopener,noreferrer');
    };
    document.addEventListener('click', onClick);
    return () => document.removeEventListener('click', onClick);
  }, [native]);

  if (native) return null;
  return (
    <>
      {ready && !onGamePage && <UpdateBanner />}
      {!onGamePage && <IosInstallBanner />}
    </>
  );
}

function UpdateBanner() {
  return (
    <div
      className="fixed inset-x-0 z-50 flex justify-center px-4"
      style={{ bottom: 'calc(env(safe-area-inset-bottom) + 1rem)' }}
    >
      <div
        role="status"
        className="flex w-full max-w-md items-center justify-between gap-3 rounded-xl border border-line-strong bg-panel p-4 text-sm text-ink shadow-lg"
      >
        <span>
          <strong>Update available.</strong> A new version of QuickChess is ready.
        </span>
        <Button size="sm" variant="primary" onClick={applyUpdate}>
          Reload
        </Button>
      </div>
    </div>
  );
}

function readShownAt(): number | undefined {
  try {
    const value = Number(localStorage.getItem(IOS_BANNER_KEY));
    return Number.isFinite(value) && value > 0 ? value : undefined;
  } catch {
    return undefined;
  }
}

function IosInstallBanner() {
  const [show, setShow] = useState(() => {
    if (!isIosBrowser() || isStandalonePwa()) return false;
    const shownAt = readShownAt();
    return shownAt === undefined || Date.now() - shownAt >= IOS_BANNER_EVERY_MS;
  });
  if (!show) return null;
  const close = () => {
    try {
      localStorage.setItem(IOS_BANNER_KEY, String(Date.now()));
    } catch {
      // storage disabled: it shows again next visit
    }
    setShow(false);
  };
  return (
    <div
      className="fixed inset-x-0 z-40 flex justify-center px-4"
      style={{ bottom: 'calc(env(safe-area-inset-bottom) + 1rem)' }}
    >
      <aside
        aria-label="Add QuickChess to your Home Screen"
        className="w-full max-w-md rounded-xl border border-line-strong bg-panel p-4 text-sm text-ink shadow-lg"
      >
        <p>
          <strong>Get the QuickChess app:</strong> tap <strong>Share</strong> (the square with an
          arrow), then <strong>Add to Home Screen</strong>. It opens full-screen, like an app.
        </p>
        <div className="mt-3 flex justify-end">
          <Button size="sm" variant="ghost" onClick={close}>
            Not now
          </Button>
        </div>
      </aside>
    </div>
  );
}
