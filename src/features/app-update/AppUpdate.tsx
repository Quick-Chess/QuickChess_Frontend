/**
 * The in-app update's messages (GitHub issue #76). Renders nothing on the website.
 *
 * - A banner at the bottom: progress (when checking by hand), "Update ready · Install now", the
 *   one-time "allow installs" step, errors with Retry.
 * - "Update required": a screen covering the app when the server no longer serves this version
 *   (HTTP 426 / socket 4426, backend #100), with the same steps and no way around it.
 */
import { useEffect, useSyncExternalStore } from 'react';
import { isNativeApp } from '../../shared/lib/platform.ts';
import { getUpgradeRequired, subscribeUpgradeRequired } from '../../shared/lib/upgradeRequired.ts';
import { onAppActiveChange, openExternal } from '../../shared/native/index.ts';
import { Button } from '../../shared/ui/index.ts';
import { channelFor } from './release.ts';
import type { Updater, UpdateState } from './updater.ts';
import { updater as appUpdater } from './instance.ts';

const DOWNLOAD_PAGE = {
  release:
    'https://github.com/Quick-Chess/QuickChess_Frontend/releases/latest/download/quickchess.apk',
  debug:
    'https://github.com/Quick-Chess/QuickChess_Frontend/releases/download/android-debug-latest/quickchess-debug.apk',
};

/** How long "You have the latest version" stays. */
export const UP_TO_DATE_MS = 4000;

export function AppUpdate({ updater = appUpdater }: { updater?: Updater }) {
  const native = isNativeApp();
  const state = useSyncExternalStore(updater.subscribe, updater.getState);

  useEffect(() => {
    if (!native) return;
    void updater.check(); // automatic: at most every 6 hours
    const stopActive = onAppActiveChange((active) => {
      if (active) void updater.resumed();
    });
    const onRequired = () => {
      const info = getUpgradeRequired();
      if (info) updater.require(info);
    };
    onRequired(); // reported before this mounted
    const stopRequired = subscribeUpgradeRequired(onRequired);
    return () => {
      stopActive();
      stopRequired();
    };
  }, [native, updater]);

  const { phase, visible, required } = state;
  useEffect(() => {
    if (phase.kind !== 'up-to-date' || required) return;
    const timer = setTimeout(() => updater.dismiss(), UP_TO_DATE_MS);
    return () => clearTimeout(timer);
  }, [phase.kind, required, updater]);

  if (!native) return null;
  if (required) return <UpdateRequired state={state} updater={updater} />;
  if (!visible || phase.kind === 'idle') return null;
  return (
    <div
      className="fixed inset-x-0 z-50 flex justify-center px-4"
      style={{ bottom: 'calc(env(safe-area-inset-bottom) + 1rem)' }}
    >
      <div
        role="status"
        className="w-full max-w-md rounded-xl border border-line-strong bg-panel p-4 text-sm text-ink shadow-lg"
      >
        <Message state={state} />
        <Actions state={state} updater={updater} />
      </div>
    </div>
  );
}

function UpdateRequired({ state, updater }: { state: UpdateState; updater: Updater }) {
  const { required, installedVersion } = state;
  const channel = channelFor(installedVersion ?? '');
  const fallback =
    channel === 'debug' ? DOWNLOAD_PAGE.debug : (required?.downloadUrl ?? DOWNLOAD_PAGE.release);
  return (
    <div
      role="alertdialog"
      aria-modal="true"
      aria-labelledby="update-required-title"
      className="fixed inset-0 z-[60] flex items-center justify-center bg-stone-900 p-6"
    >
      <div className="w-full max-w-md space-y-4 text-ink">
        <h2 id="update-required-title" className="text-2xl font-bold">
          Update required
        </h2>
        <p className="text-ink-muted">
          This version of QuickChess{installedVersion ? ` (v${installedVersion})` : ''} no longer
          works with the server. Update to version {required?.minVersion} or newer to keep playing.
          Your account and games stay as they are.
        </p>
        <div className="rounded-xl border border-line-strong bg-panel p-4 text-sm">
          <Message state={state} />
          <Actions state={state} updater={updater} />
        </div>
        <p className="text-sm text-ink-muted">
          Not working?{' '}
          <button
            type="button"
            className="text-accent-strong underline"
            onClick={() => void openExternal(fallback)}
          >
            Download the app in the browser
          </button>{' '}
          and tap the file.
        </p>
      </div>
    </div>
  );
}

function Message({ state }: { state: UpdateState }) {
  const { phase, required, installedVersion } = state;
  switch (phase.kind) {
    case 'idle':
    case 'checking':
      return <p>Checking for updates…</p>;
    case 'up-to-date':
      return required ? (
        <p>No newer version has been published yet. Try again in a few minutes.</p>
      ) : (
        <p>You have the latest version{installedVersion ? ` (v${installedVersion})` : ''}.</p>
      );
    case 'downloading':
      return (
        <div>
          <p>
            Downloading version {phase.release.version}…
            {phase.percent !== undefined && ` ${phase.percent}%`}
          </p>
          <div
            role="progressbar"
            aria-label="Download progress"
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={phase.percent}
            className="mt-2 h-1.5 overflow-hidden rounded-full bg-stone-700"
          >
            <div
              className="h-full bg-accent transition-[width]"
              style={{ width: `${phase.percent ?? 0}%` }}
            />
          </div>
        </div>
      );
    case 'ready':
      return (
        <p>
          <strong>Update ready · version {phase.release.version}.</strong> Installing takes a few
          seconds; your login and games stay.
        </p>
      );
    case 'needs-permission':
      return (
        <p>
          <strong>Allow QuickChess to install its updates.</strong> On the next screen, turn on
          “Allow from this source”, then come back here.
        </p>
      );
    case 'failed':
      return <p>{FAILURES[phase.reason]}</p>;
  }
}

const FAILURES = {
  network: 'Couldn’t download the update. Check your connection and try again.',
  checksum: 'The download was damaged, so it wasn’t installed. Try again.',
  space: 'Not enough free storage for the update. Free up some space and try again.',
  'no-release': 'Couldn’t find the update right now. Try again later.',
  installer: 'Couldn’t open Android’s installer. Try again.',
} as const;

function Actions({ state, updater }: { state: UpdateState; updater: Updater }) {
  const { phase, required } = state;
  const later = !required && (
    <Button size="sm" variant="ghost" onClick={() => updater.dismiss()}>
      {phase.kind === 'failed' || phase.kind === 'up-to-date' ? 'Close' : 'Later'}
    </Button>
  );
  let primary = null;
  switch (phase.kind) {
    case 'ready':
      primary = (
        <Button size="sm" variant="primary" onClick={() => void updater.install()}>
          Install now
        </Button>
      );
      break;
    case 'needs-permission':
      primary = (
        <Button size="sm" variant="primary" onClick={() => void updater.openInstallSettings()}>
          Open settings
        </Button>
      );
      break;
    case 'failed':
      primary = (
        <Button
          size="sm"
          variant="primary"
          onClick={() =>
            void (phase.reason === 'installer'
              ? updater.install()
              : updater.check({ byHand: true }))
          }
        >
          {phase.reason === 'installer' ? 'Try again' : 'Retry'}
        </Button>
      );
      break;
    case 'up-to-date':
      if (required) {
        primary = (
          <Button size="sm" variant="primary" onClick={() => void updater.check({ byHand: true })}>
            Check again
          </Button>
        );
      }
      break;
    default:
      break;
  }
  if (!primary && !later) return null;
  return (
    <div className="mt-3 flex justify-end gap-2">
      {later}
      {primary}
    </div>
  );
}
