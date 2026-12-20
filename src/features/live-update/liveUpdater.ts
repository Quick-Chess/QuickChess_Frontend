/**
 * When the Android app takes a live update of its web code (GitHub issue #77). Native parts and
 * the network are passed in, so the rules are tested without a phone.
 *
 * - Only in apps built with live updates on (a signing key exists) and knowing their own build
 *   time: otherwise nothing happens.
 * - At start and when the app comes back, at most once an hour (by hand: any time).
 * - Only a bundle NEWER than the code running now (its commit time), never one that failed here
 *   before (rolled back).
 * - Only if this APK's native level is high enough for it (minNativeLevel); otherwise the APK update (#76) is
 *   offered instead and the bundle waits.
 * - Downloaded in the background, used from the next start of the app (after it was closed):
 *   never in the middle of a game.
 */
import { parseLiveRelease, type LiveRelease } from './liveRelease.ts';

export type LiveUpdateResult =
  | 'off'
  | 'not-due'
  | 'none'
  | 'up-to-date'
  | 'needs-native'
  | 'rolled-back-before'
  | 'scheduled'
  | 'failed';

export interface LiveUpdaterDeps {
  /** Built with a signing key and NEXT_PUBLIC_LIVE_UPDATES=1. */
  enabled: boolean;
  /** NEXT_PUBLIC_BUILD_TIME of the code running now (Unix seconds). */
  runningBuiltAt: number | undefined;
  fetchRelease(): Promise<unknown>;
  /** android/native-level of the installed APK. */
  nativeLevel(): Promise<number>;
  download(release: LiveRelease): Promise<{ id: string }>;
  downloaded(): Promise<{ id: string; version: string }[]>;
  applyOnNextStart(id: string): Promise<void>;
  /** The APK is too old for the new code: look for an APK update (#76). */
  offerNativeUpdate(): void;
  storage: Pick<Storage, 'getItem' | 'setItem'>;
  now(): number;
}

export const LIVE_CHECK_EVERY_MS = 60 * 60 * 1000;
const CHECKED_AT = 'quickchess.liveUpdateCheckedAt';
const SCHEDULED = 'quickchess.liveUpdateScheduled';
const ROLLED_BACK = 'quickchess.liveUpdateRolledBack';

export class LiveUpdater {
  readonly #deps: LiveUpdaterDeps;
  #running = false;

  constructor(deps: LiveUpdaterDeps) {
    this.#deps = deps;
  }

  async check({ force = false } = {}): Promise<LiveUpdateResult> {
    const deps = this.#deps;
    if (!deps.enabled || deps.runningBuiltAt === undefined) return 'off';
    if (this.#running) return 'not-due';
    const checkedAt = Number(deps.storage.getItem(CHECKED_AT)) || 0;
    const now = deps.now();
    if (!force && checkedAt > 0 && now >= checkedAt && now - checkedAt < LIVE_CHECK_EVERY_MS) {
      return 'not-due';
    }
    this.#running = true;
    deps.storage.setItem(CHECKED_AT, String(now));
    try {
      const release = parseLiveRelease(await deps.fetchRelease());
      if (!release) return 'none';
      if (release.builtAt <= deps.runningBuiltAt) return 'up-to-date';
      if (deps.storage.getItem(ROLLED_BACK) === release.version) return 'rolled-back-before';
      if ((await deps.nativeLevel()) < release.minNativeLevel) {
        deps.offerNativeUpdate();
        return 'needs-native';
      }
      if (deps.storage.getItem(SCHEDULED) === release.version) return 'scheduled';
      const existing = (await deps.downloaded()).find((b) => b.version === release.version);
      const { id } = existing ?? (await deps.download(release));
      await deps.applyOnNextStart(id);
      deps.storage.setItem(SCHEDULED, release.version);
      return 'scheduled';
    } catch {
      return 'failed'; // quiet: the next check tries again
    } finally {
      this.#running = false;
    }
  }

  /** A bundle failed its start (no notifyAppReady in 10 s) and was rolled back: never retry it. */
  rolledBack(version: string): void {
    this.#deps.storage.setItem(ROLLED_BACK, version);
    console.warn(`[live-update] Bundle ${version} failed to start and was rolled back`);
  }
}
