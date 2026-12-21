/**
 * In-app updates of the Android app (GitHub issue #76): what the update banner and the
 * "Update required" screen show, and the steps behind their buttons. Native parts and the
 * network are passed in, so tests run without a phone.
 *
 *   automatic   at app start and when the app comes back, at most every 6 hours: a newer
 *               release is downloaded quietly, then "Update ready · Install now" appears.
 *               Failures stay quiet (the next check tries again).
 *   by hand     tapping the version at the top: "Checking…", progress, "You have the latest
 *               version", or a clear error with Retry.
 *   required    the server answered 426 / closed the game socket with 4426 (backend #100): a
 *               blocking screen that downloads and installs the same way.
 *
 * Installing opens Android's installer (Android always asks the player to confirm). The first
 * time, Android needs "Allow from this source" for QuickChess: we explain it and open that
 * setting; coming back to the app re-checks it.
 */
import type { DownloadFailure, NativeUpdater } from '../../shared/native/appUpdater.ts';
import { DownloadError } from '../../shared/native/appUpdater.ts';
import type { UpgradeRequired } from '../../shared/lib/upgradeRequired.ts';
import {
  channelFor,
  CHANNELS,
  isAutoCheckDue,
  isNewer,
  parseRelease,
  type AppRelease,
} from '../../shared/lib/appRelease.ts';

export type UpdatePhase =
  | { kind: 'idle' }
  | { kind: 'checking' }
  | { kind: 'up-to-date' }
  | { kind: 'downloading'; release: AppRelease; percent?: number }
  | { kind: 'ready'; release: AppRelease; path: string }
  | { kind: 'needs-permission'; release: AppRelease; path: string }
  | { kind: 'failed'; reason: DownloadFailure | 'no-release' }
  // The installer couldn't open: the download is kept, so "Try again" reopens it (#120).
  | { kind: 'failed'; reason: 'installer'; release: AppRelease; path: string };

export interface UpdateState {
  phase: UpdatePhase;
  /** Started by hand (or required): show progress and errors, not only "ready". */
  visible: boolean;
  /** The server no longer serves this version: the blocking screen. */
  required?: UpgradeRequired;
  /** e.g. "1.0.7" or "1.0.31-debug"; undefined until known (and on the website). */
  installedVersion?: string;
}

export interface UpdaterDeps {
  native: NativeUpdater;
  installedVersion(): Promise<string | undefined>;
  /** GET a GitHub API address, resolving the JSON. */
  fetchJson(url: string): Promise<unknown>;
  storage: Pick<Storage, 'getItem' | 'setItem'>;
  now(): number;
}

const CHECKED_AT_KEY = 'quickchess.appUpdateCheckedAt';

export class Updater {
  readonly #deps: UpdaterDeps;
  #state: UpdateState = { phase: { kind: 'idle' }, visible: false };
  readonly #listeners = new Set<() => void>();

  constructor(deps: UpdaterDeps) {
    this.#deps = deps;
  }

  getState = (): UpdateState => this.#state;

  subscribe = (listener: () => void): (() => void) => {
    this.#listeners.add(listener);
    return () => this.#listeners.delete(listener);
  };

  #set(patch: Partial<UpdateState>) {
    this.#state = { ...this.#state, ...patch };
    for (const listener of this.#listeners) listener();
  }

  #busy(): boolean {
    const { kind } = this.#state.phase;
    return kind === 'checking' || kind === 'downloading';
  }

  /**
   * Looks for a newer release and downloads it. `byHand`: show every step. `force`: skip the
   * 6-hour wait but stay quiet (live updates found code that needs a newer APK, #77).
   */
  async check({ byHand = false, force = false } = {}): Promise<void> {
    if (this.#busy()) {
      if (byHand) this.#set({ visible: true });
      return;
    }
    const installed = this.#state.installedVersion ?? (await this.#deps.installedVersion());
    if (!installed) return;
    if (installed !== this.#state.installedVersion) this.#set({ installedVersion: installed });

    const { phase } = this.#state;
    if (phase.kind === 'ready' || phase.kind === 'needs-permission') {
      if (byHand) this.#set({ visible: true }); // already downloaded: offer it again
      return;
    }
    const visible = byHand || this.#state.required !== undefined;
    if (!visible && !force && !isAutoCheckDue(this.#checkedAt(), this.#deps.now())) return;

    this.#set({ phase: { kind: 'checking' }, visible });
    this.#deps.storage.setItem(CHECKED_AT_KEY, String(this.#deps.now()));
    const channel = channelFor(installed);
    let release: AppRelease | undefined;
    try {
      release = parseRelease(await this.#deps.fetchJson(CHANNELS[channel].api), channel);
    } catch {
      this.#fail('network');
      return;
    }
    if (!release) {
      this.#fail('no-release');
      return;
    }
    if (!isNewer(release, installed)) {
      this.#set({ phase: visible ? { kind: 'up-to-date' } : { kind: 'idle' } });
      return;
    }
    await this.#download(release);
  }

  async #download(release: AppRelease) {
    this.#set({ phase: { kind: 'downloading', release } });
    try {
      const path = await this.#deps.native.download(
        { url: release.apkUrl, version: release.version, sha256: release.sha256 },
        (percent) => {
          const { phase } = this.#state;
          if (phase.kind === 'downloading' && phase.percent !== percent) {
            this.#set({ phase: { ...phase, percent } });
          }
        },
      );
      // Ready is always shown, also after a quiet automatic download.
      this.#set({ phase: { kind: 'ready', release, path }, visible: true });
    } catch (error) {
      this.#fail(error instanceof DownloadError ? error.reason : 'network');
    }
  }

  #fail(reason: DownloadFailure | 'no-release') {
    // Automatic checks fail quietly; the next one tries again.
    if (this.#state.visible) this.#set({ phase: { kind: 'failed', reason } });
    else this.#set({ phase: { kind: 'idle' } });
  }

  /** "Install now": Android's installer, or first the one-time permission. */
  async install(): Promise<void> {
    const { phase } = this.#state;
    const retry = phase.kind === 'failed' && phase.reason === 'installer';
    if (phase.kind !== 'ready' && phase.kind !== 'needs-permission' && !retry) return;
    const { release, path } = phase;
    let allowed: boolean;
    try {
      allowed = await this.#deps.native.canInstall();
    } catch {
      allowed = true; // can't tell: let the installer ask
    }
    if (!allowed) {
      this.#set({ phase: { kind: 'needs-permission', release, path }, visible: true });
      return;
    }
    this.#set({ phase: { kind: 'ready', release, path }, visible: true });
    try {
      // Stays "ready": if the player cancels Android's installer, they can tap again.
      await this.#deps.native.install(path);
    } catch {
      this.#set({ phase: { kind: 'failed', reason: 'installer', release, path }, visible: true });
    }
  }

  /** "Open settings" for "Allow from this source". */
  async openInstallSettings(): Promise<void> {
    await this.#deps.native.openInstallSettings().catch(() => {});
  }

  /** The app came back to the front: re-check the permission, and maybe look for an update. */
  async resumed(): Promise<void> {
    const { phase } = this.#state;
    if (phase.kind === 'needs-permission') {
      const allowed = await this.#deps.native.canInstall().catch(() => false);
      if (allowed) await this.install();
      return;
    }
    await this.check();
  }

  /** "Later" / closing the message. Not possible while an update is required. */
  dismiss(): void {
    if (this.#state.required) return;
    const { phase } = this.#state;
    // A finished download is kept, and offered again on the next check.
    const keep = phase.kind === 'ready' || phase.kind === 'needs-permission';
    this.#set({ visible: false, phase: keep ? phase : { kind: 'idle' } });
  }

  /** The server no longer serves this version: block the app and start the update. */
  require(info: UpgradeRequired): void {
    this.#set({ required: info, visible: true });
    const { kind } = this.#state.phase;
    if (kind === 'idle' || kind === 'up-to-date' || kind === 'failed') void this.check();
  }

  #checkedAt(): number | undefined {
    const value = Number(this.#deps.storage.getItem(CHECKED_AT_KEY));
    return Number.isFinite(value) && value > 0 ? value : undefined;
  }
}
