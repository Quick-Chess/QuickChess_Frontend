/**
 * "This app is too old for the server" (backend #100), reported by the API client (HTTP 426
 * UPGRADE_REQUIRED) and the game socket (close code 4426), and shown by features/app-update as a
 * blocking "Update required" screen (#76). A tiny store, so the shared layers don't depend on
 * the feature.
 */
export interface UpgradeRequired {
  /** The oldest version the server still serves, e.g. "1.0.9". */
  minVersion: string;
  /** Where the newest APK can be downloaded (the backend's ANDROID_DOWNLOAD_URL). */
  downloadUrl?: string;
}

let current: UpgradeRequired | undefined;
const listeners = new Set<() => void>();

export function reportUpgradeRequired(info: UpgradeRequired): void {
  if (current?.minVersion === info.minVersion && current.downloadUrl === info.downloadUrl) return;
  current = { minVersion: info.minVersion, downloadUrl: info.downloadUrl ?? current?.downloadUrl };
  for (const listener of listeners) listener();
}

export function getUpgradeRequired(): UpgradeRequired | undefined {
  return current;
}

export function subscribeUpgradeRequired(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** Tests only. */
export function resetUpgradeRequired(): void {
  current = undefined;
  for (const listener of listeners) listener();
}

/** Reads the 426 body's details ({ minVersion, downloadUrl }); undefined if they don't fit. */
export function readUpgradeDetails(details: unknown): UpgradeRequired | undefined {
  if (!details || typeof details !== 'object') return undefined;
  const { minVersion, downloadUrl } = details as Record<string, unknown>;
  if (typeof minVersion !== 'string' || minVersion.length === 0) return undefined;
  return {
    minVersion,
    downloadUrl:
      typeof downloadUrl === 'string' && downloadUrl.startsWith('https://')
        ? downloadUrl
        : undefined,
  };
}
