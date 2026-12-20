/**
 * What the Android app adds around the screens (GitHub issue #71). Renders nothing on the
 * website.
 *
 * - Hides the launch screen once the first screen is drawn.
 * - The back button / gesture (rules in shared/native/backButton.ts), with a "Press back again
 *   to exit" hint on the start screens.
 * - Links to other sites open in the phone's browser, never inside the app.
 */
import { useEffect, useRef, useState } from 'react';
import { useLocation, useNavigate } from 'react-router';
import { isNativeApp } from '../../shared/lib/platform.ts';
import {
  closeOverlay,
  decideBack,
  EXIT_WINDOW_MS,
  exitApp,
  hideSplashScreen,
  onBackButton,
  openExternal,
  topOverlay,
} from '../../shared/native/index.ts';

export function NativeAppShell() {
  const native = isNativeApp();
  const navigate = useNavigate();
  const location = useLocation();
  // Read inside the listener, which is registered once.
  const pathRef = useRef(location.pathname);
  useEffect(() => {
    pathRef.current = location.pathname;
  }, [location.pathname]);
  const exitHintAt = useRef(0);
  const [exitHint, setExitHint] = useState(false);

  useEffect(() => {
    if (!native) return;
    void hideSplashScreen().catch(() => {});
  }, [native]);

  useEffect(() => {
    if (!native) return;
    return onBackButton(({ canGoBack }) => {
      const overlay = topOverlay();
      const action = decideBack({
        path: pathRef.current,
        overlayOpen: overlay !== null,
        canGoBack,
        now: Date.now(),
        exitHintAt: exitHintAt.current,
      });
      switch (action) {
        case 'close-overlay':
          closeOverlay(overlay!);
          break;
        case 'show-exit-hint':
          exitHintAt.current = Date.now();
          setExitHint(true);
          break;
        case 'exit':
          void exitApp();
          break;
        case 'back':
          navigate(-1);
          break;
        case 'home':
          navigate('/', { replace: true });
          break;
      }
    });
  }, [native, navigate]);

  useEffect(() => {
    if (!exitHint) return;
    const timer = setTimeout(() => setExitHint(false), EXIT_WINDOW_MS);
    return () => clearTimeout(timer);
  }, [exitHint]);

  useEffect(() => {
    if (!native) return;
    const onClick = (event: MouseEvent) => {
      if (event.defaultPrevented || event.button !== 0) return;
      const link = (event.target as Element | null)?.closest?.('a[href]');
      if (!(link instanceof HTMLAnchorElement)) return;
      const url = new URL(link.href, window.location.href);
      if (url.origin === window.location.origin) return; // in-app link: the router handles it
      event.preventDefault();
      void openExternal(url.href);
    };
    document.addEventListener('click', onClick);
    return () => document.removeEventListener('click', onClick);
  }, [native]);

  if (!native || !exitHint) return null;
  return (
    <div
      role="status"
      className="pointer-events-none fixed inset-x-0 z-50 flex justify-center"
      style={{ bottom: 'calc(env(safe-area-inset-bottom) + 1.5rem)' }}
    >
      <span className="rounded-full bg-panel px-4 py-2 text-sm text-ink shadow-lg">
        Press back again to exit
      </span>
    </div>
  );
}
