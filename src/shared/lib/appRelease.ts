/**
 * The Android app's releases on GitHub, read through GitHub's public API (no login; it allows
 * requests from any origin): where installed apps look for updates (#76), and what the download
 * page shows (#78).
 *
 * - The signed app ("QuickChess") follows the latest release, "QuickChess for Android <version>",
 *   asset quickchess.apk (android-release.yml).
 * - The debug app ("QuickChess Dev", version "…-debug") follows the one debug pre-release,
 *   android-debug-latest, "QuickChess Dev <version> …", asset quickchess-debug.apk (android.yml).
 *
 * The APK's SHA-256 comes from GitHub's asset `digest` ("sha256:<hex>"), computed by GitHub on
 * upload; the native side checks the download against it before offering to install.
 */
import { z } from 'zod';
import { withTimeout } from './timeout.ts';
import { compareVersions, findVersion } from './versions.ts';

const REPO_API = 'https://api.github.com/repos/Quick-Chess/QuickChess_Frontend';

export type Channel = 'release' | 'debug';

export const CHANNELS: Record<Channel, { api: string; asset: string }> = {
  release: { api: `${REPO_API}/releases/latest`, asset: 'quickchess.apk' },
  debug: { api: `${REPO_API}/releases/tags/android-debug-latest`, asset: 'quickchess-debug.apk' },
};

/** An update an installed app can download. */
export interface AppRelease {
  /** e.g. "1.0.12" */
  version: string;
  apkUrl: string;
  /** Lower-case hex. */
  sha256: string;
  /** The APK's size in bytes. */
  size?: number;
}

/** The stable download links (they always serve the newest APK of each kind). */
export const DOWNLOAD_LINKS: Record<Channel, string> = {
  release:
    'https://github.com/Quick-Chess/QuickChess_Frontend/releases/latest/download/quickchess.apk',
  debug:
    'https://github.com/Quick-Chess/QuickChess_Frontend/releases/download/android-debug-latest/quickchess-debug.apk',
};

const releaseSchema = z.object({
  name: z.string().nullish(),
  tag_name: z.string(),
  draft: z.boolean().optional(),
  assets: z.array(
    z.object({
      name: z.string(),
      browser_download_url: z.string(),
      digest: z.string().nullish(),
      size: z.number().optional(),
    }),
  ),
});

export function channelFor(installedVersion: string): Channel {
  return installedVersion.endsWith('-debug') ? 'debug' : 'release';
}

/** The release's version, APK and SHA-256; undefined if anything needed is missing or odd. */
export function parseRelease(json: unknown, channel: Channel): AppRelease | undefined {
  const parsed = releaseSchema.safeParse(json);
  if (!parsed.success || parsed.data.draft) return undefined;
  const { name, tag_name: tag, assets } = parsed.data;
  const version = findVersion(name ?? '') ?? findVersion(tag);
  const apk = assets.find((asset) => asset.name === CHANNELS[channel].asset);
  const sha256 = /^sha256:([0-9a-f]{64})$/i.exec(apk?.digest ?? '')?.[1]?.toLowerCase();
  if (!version || !apk || !sha256) return undefined;
  if (!apk.browser_download_url.startsWith('https://github.com/')) return undefined;
  return { version, apkUrl: apk.browser_download_url, sha256, size: apk.size };
}

export function isNewer(release: AppRelease, installedVersion: string): boolean {
  return compareVersions(release.version, installedVersion) > 0;
}

/** Automatic checks: at most this often (the API allows 60 requests an hour per address). */
export const AUTO_CHECK_EVERY_MS = 6 * 60 * 60 * 1000;

export function isAutoCheckDue(lastCheckedAt: number | undefined, now: number): boolean {
  return (
    lastCheckedAt === undefined || now - lastCheckedAt >= AUTO_CHECK_EVERY_MS || now < lastCheckedAt
  );
}

/** GET a GitHub API address (15 s limit), resolving the JSON. */
export async function fetchGitHubJson(url: string): Promise<unknown> {
  const response = await withTimeout(
    fetch(url, { headers: { accept: 'application/vnd.github+json' } }),
    15_000,
    'GitHub',
  );
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  return response.json();
}

/** The newest release of a kind, or undefined if it can't be read. */
export async function fetchLatestRelease(channel: Channel): Promise<AppRelease | undefined> {
  return parseRelease(await fetchGitHubJson(CHANNELS[channel].api), channel);
}
