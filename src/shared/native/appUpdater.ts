/**
 * The app's own native plugin for in-app updates (AppUpdaterPlugin.java, GitHub issue #76):
 * download a checked APK and open Android's installer. Inside the Android app only.
 *
 * The plugin object is created on first use and only ever returned from this synchronous
 * function: never return or `await` a plugin object from async code (#93).
 */
import { registerPlugin, type PluginListenerHandle } from '@capacitor/core';

interface AppUpdaterPlugin {
  nativeLevel(): Promise<{ level: number }>;
  canInstall(): Promise<{ allowed: boolean }>;
  openInstallSettings(): Promise<void>;
  download(options: { url: string; version: string; sha256: string }): Promise<{ path: string }>;
  install(options: { path: string }): Promise<void>;
  addListener(
    event: 'downloadProgress',
    listener: (progress: { percent: number }) => void,
  ): Promise<PluginListenerHandle>;
}

/** Why a download failed, from the plugin's error codes. */
export type DownloadFailure = 'network' | 'checksum' | 'space';

export interface NativeUpdater {
  canInstall(): Promise<boolean>;
  openInstallSettings(): Promise<void>;
  /** Resolves the downloaded file's path once its SHA-256 matched; rejects with a DownloadError. */
  download(
    options: { url: string; version: string; sha256: string },
    onProgress: (percent: number) => void,
  ): Promise<string>;
  install(path: string): Promise<void>;
}

export class DownloadError extends Error {
  readonly reason: DownloadFailure;
  constructor(reason: DownloadFailure, message: string) {
    super(message);
    this.name = 'DownloadError';
    this.reason = reason;
  }
}

let plugin: AppUpdaterPlugin | undefined;
function appUpdater(): AppUpdaterPlugin {
  plugin ??= registerPlugin<AppUpdaterPlugin>('AppUpdater');
  return plugin;
}

function failureOf(error: unknown): DownloadFailure {
  const code = (error as { code?: unknown } | null)?.code;
  if (code === 'CHECKSUM') return 'checksum';
  if (code === 'NO_SPACE') return 'space';
  return 'network';
}

/**
 * This APK's native level (android/native-level, #77), or 0 for apps from before live updates
 * (their plugin has no such method) and outside the app.
 */
export async function getNativeLevel(): Promise<number> {
  try {
    const { level } = await appUpdater().nativeLevel();
    return Number.isInteger(level) ? level : 0;
  } catch {
    return 0;
  }
}

export const nativeUpdater: NativeUpdater = {
  async canInstall() {
    const { allowed } = await appUpdater().canInstall();
    return allowed;
  },
  async openInstallSettings() {
    await appUpdater().openInstallSettings();
  },
  async download(options, onProgress) {
    const handle = await appUpdater().addListener('downloadProgress', ({ percent }) =>
      onProgress(percent),
    );
    try {
      const { path } = await appUpdater().download(options);
      return path;
    } catch (error) {
      throw new DownloadError(failureOf(error), (error as Error)?.message ?? 'Download failed');
    } finally {
      void handle.remove();
    }
  },
  async install(path) {
    await appUpdater().install({ path });
  },
};
