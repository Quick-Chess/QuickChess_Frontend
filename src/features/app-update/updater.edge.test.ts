/** The in-app updater's edge cases (#75, #76, #116), next to the main flows in updater.test.ts. */
import { describe, expect, it, vi } from 'vitest';
import { makeUpdater } from './testUpdater.ts';

const now = 1_800_000_000_000;

describe('check', () => {
  /** Starts a check that stays at "checking" until `finish()`. */
  async function checkInProgress(made: ReturnType<typeof makeUpdater>) {
    let finish!: () => void;
    made.fetchJson.mockImplementationOnce(
      () =>
        new Promise(
          (resolve) => (finish = () => resolve({ name: 'none', tag_name: 'none', assets: [] })),
        ),
    );
    const first = made.updater.check({ force: true });
    await vi.waitFor(() => expect(made.updater.getState().phase.kind).toBe('checking'));
    return async () => {
      finish();
      await first;
    };
  }

  it('a check by hand while one is running only brings the message forward', async () => {
    const made = makeUpdater();
    const finish = await checkInProgress(made);
    await made.updater.check({ byHand: true });
    expect(made.fetchJson).toHaveBeenCalledOnce();
    expect(made.updater.getState().visible).toBe(true);
    await finish();
  });

  it('a quiet check while one runs does nothing', async () => {
    const made = makeUpdater();
    const finish = await checkInProgress(made);
    await made.updater.check();
    expect(made.fetchJson).toHaveBeenCalledOnce();
    expect(made.updater.getState().visible).toBe(false);
    await finish();
  });

  it('no installed version (the website) → never checks', async () => {
    const { updater, fetchJson } = makeUpdater({ installed: '' });
    await updater.check({ byHand: true });
    expect(fetchJson).not.toHaveBeenCalled();
  });

  it('force (live updates need a newer APK): skips the 6 hours, stays quiet', async () => {
    const { updater, fetchJson } = makeUpdater({ checkedAt: now - 1000 });
    await updater.check({ force: true });
    expect(fetchJson).toHaveBeenCalledOnce();
    expect(updater.getState().phase.kind).toBe('ready'); // a finished download is always shown
  });

  it('a release without the APK → "no release" when checking by hand, quiet otherwise', async () => {
    const quiet = makeUpdater();
    quiet.fetchJson.mockResolvedValueOnce({ tag_name: 'android-v1.0.9', assets: [] } as never);
    await quiet.updater.check();
    expect(quiet.updater.getState()).toMatchObject({ phase: { kind: 'idle' }, visible: false });

    const byHand = makeUpdater();
    byHand.fetchJson.mockResolvedValueOnce({ tag_name: 'android-v1.0.9', assets: [] } as never);
    await byHand.updater.check({ byHand: true });
    expect(byHand.updater.getState().phase).toEqual({ kind: 'failed', reason: 'no-release' });
  });

  it('an unexpected download error counts as a network problem', async () => {
    const { updater, native } = makeUpdater();
    native.download.mockRejectedValueOnce(new TypeError('boom'));
    await updater.check({ byHand: true });
    expect(updater.getState().phase).toEqual({ kind: 'failed', reason: 'network' });
  });

  it('progress updates once per new percent', async () => {
    const { updater, native } = makeUpdater();
    const seen: number[] = [];
    updater.subscribe(() => {
      const { phase } = updater.getState();
      if (phase.kind === 'downloading' && phase.percent !== undefined) seen.push(phase.percent);
    });
    native.download.mockImplementationOnce(async (_options, onProgress) => {
      onProgress(10);
      onProgress(10);
      onProgress(60);
      return '/cache/x.apk';
    });
    await updater.check({ byHand: true });
    expect(seen).toEqual([10, 60]);
  });

  it('remembers the installed version after the first check', async () => {
    const { updater } = makeUpdater({ latest: '1.0.3' });
    await updater.check({ byHand: true });
    expect(updater.getState().installedVersion).toBe('1.0.3');
  });
});

describe('install, settings, resume', () => {
  it('install does nothing until an update is downloaded', async () => {
    const { updater, native } = makeUpdater();
    await updater.install();
    expect(native.install).not.toHaveBeenCalled();
  });

  it('when the phone can’t say whether installing is allowed, lets the installer ask', async () => {
    const { updater, native } = makeUpdater();
    await updater.check({ byHand: true });
    native.canInstall.mockRejectedValueOnce(new Error('unknown'));
    await updater.install();
    expect(native.install).toHaveBeenCalledOnce();
  });

  it('opening the install settings never throws', async () => {
    const { updater, native } = makeUpdater();
    native.openInstallSettings.mockRejectedValueOnce(new Error('no activity'));
    await expect(updater.openInstallSettings()).resolves.toBeUndefined();
  });

  it('back in the app, still not allowed → keeps explaining the setting', async () => {
    const { updater, phone, native } = makeUpdater({ allowed: false });
    await updater.check({ byHand: true });
    await updater.install();
    expect(updater.getState().phase.kind).toBe('needs-permission');

    native.canInstall.mockRejectedValueOnce(new Error('unknown'));
    await updater.resumed();
    expect(updater.getState().phase.kind).toBe('needs-permission');
    phone.allowed = false;
    await updater.resumed();
    expect(native.install).not.toHaveBeenCalled();
  });

  it('back in the app with nothing pending → an ordinary (throttled) check', async () => {
    const { updater, fetchJson } = makeUpdater({ checkedAt: now - 1000 });
    await updater.resumed();
    expect(fetchJson).not.toHaveBeenCalled();
    const due = makeUpdater();
    await due.updater.resumed();
    expect(due.fetchJson).toHaveBeenCalledOnce();
  });
});

describe('dismiss and require', () => {
  it('"Later" keeps a finished download for the next check, and forgets anything else', async () => {
    const ready = makeUpdater();
    await ready.updater.check({ byHand: true });
    ready.updater.dismiss();
    expect(ready.updater.getState()).toMatchObject({ visible: false, phase: { kind: 'ready' } });

    const upToDate = makeUpdater({ latest: '1.0.3' });
    await upToDate.updater.check({ byHand: true });
    upToDate.updater.dismiss();
    expect(upToDate.updater.getState()).toMatchObject({ visible: false, phase: { kind: 'idle' } });
  });

  it('required while a download is ready: shown, no second check', async () => {
    const { updater, fetchJson } = makeUpdater();
    await updater.check({ byHand: true });
    updater.require({ minVersion: '1.0.4' });
    expect(updater.getState()).toMatchObject({ visible: true, phase: { kind: 'ready' } });
    expect(fetchJson).toHaveBeenCalledOnce();
  });

  it('required after a failure starts a new check', async () => {
    const { updater, native, fetchJson } = makeUpdater({ download: 'network' });
    await updater.check({ byHand: true });
    native.download.mockResolvedValueOnce('/cache/x.apk');
    updater.require({ minVersion: '1.0.4' });
    await vi.waitFor(() => expect(updater.getState().phase.kind).toBe('ready'));
    expect(fetchJson).toHaveBeenCalledTimes(2);
  });
});
