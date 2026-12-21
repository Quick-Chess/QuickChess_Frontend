import { describe, expect, it } from 'vitest';
import { AUTO_CHECK_EVERY_MS } from '../../shared/lib/appRelease.ts';
import { makeUpdater, SHA } from './testUpdater.ts';

const now = 1_800_000_000_000;

describe('automatic check (#76)', () => {
  it('a newer release: downloads quietly with its SHA-256, then shows "ready"', async () => {
    const { updater, native } = makeUpdater();

    await updater.check();

    expect(native.download).toHaveBeenCalledWith(
      expect.objectContaining({ version: '1.0.4', sha256: SHA }),
      expect.any(Function),
    );
    expect(updater.getState()).toMatchObject({
      phase: { kind: 'ready', path: '/cache/updates/quickchess-1.0.4.apk' },
      visible: true,
    });
  });

  it('at most every 6 hours', async () => {
    const recent = makeUpdater({ checkedAt: now - AUTO_CHECK_EVERY_MS + 60_000 });
    await recent.updater.check();
    expect(recent.fetchJson).not.toHaveBeenCalled();

    const due = makeUpdater({ checkedAt: now - AUTO_CHECK_EVERY_MS });
    await due.updater.check();
    expect(due.fetchJson).toHaveBeenCalledOnce();
    expect(due.store.get('quickchess.appUpdateCheckedAt')).toBe(String(now));
  });

  it('nothing newer, or a failure: stays quiet', async () => {
    const same = makeUpdater({ latest: '1.0.3' });
    await same.updater.check();
    expect(same.updater.getState()).toMatchObject({ phase: { kind: 'idle' }, visible: false });

    const offline = makeUpdater({ latest: new Error('offline') });
    await offline.updater.check();
    expect(offline.updater.getState()).toMatchObject({ phase: { kind: 'idle' }, visible: false });

    const damaged = makeUpdater({ download: 'checksum' });
    await damaged.updater.check();
    expect(damaged.updater.getState()).toMatchObject({ phase: { kind: 'idle' }, visible: false });
  });

  it('a debug build follows the debug release', async () => {
    const { updater, fetchJson } = makeUpdater({ installed: '1.0.27-debug' });
    await updater.check();
    expect(fetchJson).toHaveBeenCalledWith(
      expect.stringContaining('/releases/tags/android-debug-latest'),
    );
  });
});

describe('check by hand', () => {
  it('ignores the 6-hour throttle; "You have the latest version"', async () => {
    const { updater, fetchJson } = makeUpdater({ latest: '1.0.3', checkedAt: now - 1000 });
    await updater.check({ byHand: true });
    expect(fetchJson).toHaveBeenCalledOnce();
    expect(updater.getState()).toMatchObject({ phase: { kind: 'up-to-date' }, visible: true });
  });

  it.each([
    ['checksum', 'checksum'],
    ['space', 'space'],
    ['network', 'network'],
  ] as const)('a download failing with %s → that error, with Retry', async (download, reason) => {
    const { updater } = makeUpdater({ download });
    await updater.check({ byHand: true });
    expect(updater.getState().phase).toEqual({ kind: 'failed', reason });
  });

  it('GitHub unreachable → network error', async () => {
    const { updater, native } = makeUpdater({ latest: new Error('offline') });
    await updater.check({ byHand: true });
    expect(updater.getState().phase).toEqual({ kind: 'failed', reason: 'network' });
    expect(native.download).not.toHaveBeenCalled();
  });

  it('already downloaded: offered again without downloading twice', async () => {
    const { updater, native } = makeUpdater();
    await updater.check();
    updater.dismiss();
    expect(updater.getState().visible).toBe(false);

    await updater.check({ byHand: true });
    expect(native.download).toHaveBeenCalledOnce();
    expect(updater.getState()).toMatchObject({ phase: { kind: 'ready' }, visible: true });
  });
});

describe('install', () => {
  it('allowed: opens Android’s installer, and stays "ready" (the player may cancel)', async () => {
    const { updater, native } = makeUpdater();
    await updater.check();
    await updater.install();
    expect(native.install).toHaveBeenCalledWith('/cache/updates/quickchess-1.0.4.apk');
    expect(updater.getState().phase.kind).toBe('ready');
  });

  it('not allowed yet: explains the setting; back in the app with it on → installs', async () => {
    const { updater, native, phone } = makeUpdater({ allowed: false });
    await updater.check();
    await updater.install();
    expect(updater.getState().phase.kind).toBe('needs-permission');
    expect(native.install).not.toHaveBeenCalled();

    await updater.openInstallSettings();
    expect(native.openInstallSettings).toHaveBeenCalled();

    phone.allowed = true;
    await updater.resumed();
    expect(native.install).toHaveBeenCalledOnce();
  });

  it('the installer can’t open → error; "Try again" reopens it', async () => {
    const { updater, native } = makeUpdater();
    native.install.mockRejectedValueOnce(new Error('no activity'));
    await updater.check();
    await updater.install();
    expect(updater.getState().phase).toMatchObject({ kind: 'failed', reason: 'installer' });

    // "Try again" reopens the installer with the same file, without downloading again (#120).
    await updater.install();
    expect(native.install).toHaveBeenCalledTimes(2);
    expect(native.install).toHaveBeenLastCalledWith('/cache/updates/quickchess-1.0.4.apk');
    expect(native.download).toHaveBeenCalledOnce();
    expect(updater.getState().phase.kind).toBe('ready');
  });
});

describe('update required (backend 426 / 4426)', () => {
  it('starts the update at once, shows every step, and can’t be dismissed', async () => {
    const { updater, fetchJson } = makeUpdater({ checkedAt: now - 1000 });
    updater.require({ minVersion: '1.0.4' });
    await expect.poll(() => updater.getState().phase.kind).toBe('ready');
    expect(fetchJson).toHaveBeenCalledOnce(); // not held back by the 6-hour throttle

    updater.dismiss();
    expect(updater.getState()).toMatchObject({ visible: true, required: { minVersion: '1.0.4' } });
  });

  it('download failures are shown (not quiet)', async () => {
    const { updater } = makeUpdater({ download: 'network' });
    updater.require({ minVersion: '1.0.4' });
    await expect
      .poll(() => updater.getState().phase)
      .toEqual({ kind: 'failed', reason: 'network' });
  });
});
