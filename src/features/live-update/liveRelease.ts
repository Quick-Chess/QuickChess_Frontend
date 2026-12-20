/**
 * The live update on offer (GitHub issue #77): the one rolling pre-release "android-live",
 * replaced by .github/workflows/android-live-update.yml on every change on main. Read through
 * GitHub's API (allowed from the app's origin).
 *
 * Its notes end with a machine-readable block:
 *
 *   <!-- quickchess-live-update
 *   {"version":"1767000000.0.0","builtAt":1767000000,"minNativeLevel":1,"checksum":"…","sessionKey":"…"}
 *   -->
 *
 * and its asset bundle.zip is the signed, encrypted web build.
 */
import { z } from 'zod';

export const LIVE_RELEASE_API =
  'https://api.github.com/repos/Quick-Chess/QuickChess_Frontend/releases/tags/android-live';
const DOWNLOAD_PREFIX =
  'https://github.com/Quick-Chess/QuickChess_Frontend/releases/download/android-live/';

export interface LiveRelease {
  /** The bundle's name: its commit time as semver, e.g. "1767000000.0.0" (#106). */
  version: string;
  /** When its code was committed (Unix seconds): newer = higher. */
  builtAt: number;
  /** The lowest native level (android/native-level) of an APK that can run this code. */
  minNativeLevel: number;
  /** Signed by the private key; checked by the plugin before anything is unpacked. */
  checksum: string;
  sessionKey: string;
  url: string;
}

const metaSchema = z.object({
  version: z.string().regex(/^[\w.-]{1,64}$/),
  builtAt: z.number().int().positive(),
  minNativeLevel: z.number().int().min(1),
  checksum: z.string().min(16),
  sessionKey: z.string().min(16),
});

const releaseSchema = z.object({
  body: z.string().nullish(),
  assets: z.array(z.object({ name: z.string(), browser_download_url: z.string() })),
});

export function parseLiveRelease(json: unknown): LiveRelease | undefined {
  const release = releaseSchema.safeParse(json);
  if (!release.success) return undefined;
  const block = /<!-- quickchess-live-update\s*([\s\S]*?)\s*-->/.exec(release.data.body ?? '')?.[1];
  if (!block) return undefined;
  let meta: z.infer<typeof metaSchema>;
  try {
    const parsed = metaSchema.safeParse(JSON.parse(block));
    if (!parsed.success) return undefined;
    meta = parsed.data;
  } catch {
    return undefined;
  }
  const zip = release.data.assets.find((asset) => asset.name === 'bundle.zip');
  if (!zip || !zip.browser_download_url.startsWith(DOWNLOAD_PREFIX)) return undefined;
  return { ...meta, url: zip.browser_download_url };
}
