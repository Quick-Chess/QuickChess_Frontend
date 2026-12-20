/**
 * /download (GitHub issue #78): how to get QuickChess on a phone. Public.
 *
 * - Android: the newest signed APK (version and size read from GitHub, #76), its stable link,
 *   a QR code for visitors on a computer, and the install steps.
 * - iPhone: Add to Home Screen from Safari (#68).
 * - Inside the app: says so, and how updates arrive.
 *
 * The visitor's own phone comes first.
 */
import { useEffect, useState } from 'react';
import { Link } from 'react-router';
import {
  DOWNLOAD_LINKS,
  fetchLatestRelease,
  type AppRelease,
} from '../../shared/lib/appRelease.ts';
import { isIosBrowser, isNativeApp } from '../../shared/lib/platform.ts';
import { buttonClassName, Card, PageHeader } from '../../shared/ui/index.ts';
import { formatSize } from './formatSize.ts';

export function DownloadPage() {
  const native = isNativeApp();
  const ios = isIosBrowser();
  // undefined: loading; null: couldn't read it (the link still works).
  const [release, setRelease] = useState<AppRelease | null>();

  useEffect(() => {
    if (native) return;
    let cancelled = false;
    fetchLatestRelease('release').then(
      (latest) => !cancelled && setRelease(latest ?? null),
      () => !cancelled && setRelease(null),
    );
    return () => {
      cancelled = true;
    };
  }, [native]);

  if (native) {
    return (
      <div className="mx-auto max-w-2xl space-y-6">
        <PageHeader title="Get QuickChess" />
        <Card title="You're using the app">
          <p className="text-ink-muted">
            It updates itself: when a new version is out, you'll see{' '}
            <strong>Update ready · Install now</strong>. To check right away, tap the version next
            to “QuickChess” at the top.
          </p>
        </Card>
      </div>
    );
  }

  const android = <AndroidCard release={release} />;
  const iphone = <IphoneCard />;
  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <PageHeader
        title="Get QuickChess"
        description="Play from your phone's home screen: the Android app, or the iPhone Home Screen app."
      />
      {ios ? (
        <>
          {iphone}
          {android}
        </>
      ) : (
        <>
          {android}
          {iphone}
        </>
      )}
      <p className="text-sm text-ink-muted">
        Problems installing? See{' '}
        <Link to="/docs/install-on-android" className="text-accent-strong underline">
          Install on Android
        </Link>
        .
      </p>
    </div>
  );
}

function AndroidCard({ release }: { release: AppRelease | null | undefined }) {
  return (
    <Card title="Android">
      <div className="flex flex-col gap-6 md:flex-row md:items-start">
        <div className="flex-1 space-y-4">
          <p className="text-ink-muted" data-testid="android-version">
            {release
              ? `Version ${release.version}${release.size ? ` · ${formatSize(release.size)}` : ''}`
              : release === undefined
                ? 'The latest version'
                : 'The latest version (details unavailable right now)'}
            {' · Android 8 or newer · free'}
          </p>
          <a
            href={DOWNLOAD_LINKS.release}
            className={buttonClassName({ variant: 'primary', className: 'inline-flex' })}
          >
            Download for Android
          </a>
          <ol className="list-decimal space-y-2 pl-5 text-sm">
            <li>
              Tap <strong>Download for Android</strong> on your phone, then open the downloaded file
              (<code>quickchess.apk</code>).
            </li>
            <li>
              The first time, Android asks to allow installs from your browser: tap{' '}
              <strong>Settings</strong>, turn on <strong>Allow from this source</strong>, and go
              back.
            </li>
            <li>
              Tap <strong>Install</strong>. If Play Protect says the app is unrecognised (normal for
              apps from outside the Play Store), tap <strong>More details → Install anyway</strong>.
            </li>
            <li>Open QuickChess and log in with your account.</li>
          </ol>
          <p className="text-sm text-ink-muted">
            The app updates itself: new versions show <strong>Update ready · Install now</strong>.
          </p>
        </div>
        <figure className="hidden shrink-0 text-center md:block">
          <img
            src="/download-qr.svg"
            alt="QR code that opens this page on your phone"
            width={176}
            height={176}
            className="rounded-lg bg-white p-2"
          />
          <figcaption className="mt-2 text-xs text-ink-muted">
            On a computer? Scan with your phone.
          </figcaption>
        </figure>
      </div>
    </Card>
  );
}

function IphoneCard() {
  return (
    <Card title="iPhone and iPad">
      <p className="mb-3 text-ink-muted">
        No App Store needed: add QuickChess to your Home Screen and open it like an app.
      </p>
      <ol className="list-decimal space-y-2 pl-5 text-sm">
        <li>
          Open <strong>chess.quadtekk.in</strong> in <strong>Safari</strong>.
        </li>
        <li>
          Tap the <strong>Share</strong> button (the square with an arrow).
        </li>
        <li>
          Scroll down and tap <strong>Add to Home Screen</strong>, then <strong>Add</strong>.
        </li>
        <li>
          Open QuickChess from your Home Screen and log in once more (it keeps its own login,
          separate from Safari).
        </li>
      </ol>
      <p className="mt-3 text-sm text-ink-muted">
        More in{' '}
        <Link to="/docs/install-on-iphone" className="text-accent-strong underline">
          Install on iPhone
        </Link>
        .
      </p>
    </Card>
  );
}
