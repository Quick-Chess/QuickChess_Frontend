import { describe, expect, it } from 'vitest';
import {
  AUTO_CHECK_EVERY_MS,
  channelFor,
  isAutoCheckDue,
  isNewer,
  parseRelease,
} from './appRelease.ts';

const SHA = 'f012657c1eb34c2c9a467f10ac3a7965242ec9b4af9a1db17ccf555270e91308';
const download = 'https://github.com/Quick-Chess/QuickChess_Frontend/releases/download';

/** Shaped like GitHub's answer for android-v1.0.3. */
const prod = {
  name: 'QuickChess for Android 1.0.3',
  tag_name: 'android-v1.0.3',
  draft: false,
  assets: [
    {
      name: 'quickchess.apk',
      browser_download_url: `${download}/android-v1.0.3/quickchess.apk`,
      digest: `sha256:${SHA}`,
    },
    { name: 'quickchess.apk.sha256', browser_download_url: `${download}/x`, digest: 'sha256:00' },
  ],
};

const debug = {
  name: 'QuickChess Dev 1.0.27 (debug, main)',
  tag_name: 'android-debug-latest',
  assets: [
    {
      name: 'quickchess-debug.apk',
      browser_download_url: `${download}/android-debug-latest/quickchess-debug.apk`,
      digest: `sha256:${SHA.toUpperCase()}`,
    },
  ],
};

describe('parseRelease (#76)', () => {
  it('the signed release: version, APK and SHA-256', () => {
    expect(parseRelease(prod, 'release')).toEqual({
      version: '1.0.3',
      apkUrl: `${download}/android-v1.0.3/quickchess.apk`,
      sha256: SHA,
    });
  });

  it('the debug pre-release: version from the title, its own APK', () => {
    expect(parseRelease(debug, 'debug')).toMatchObject({ version: '1.0.27', sha256: SHA });
  });

  it('no APK, no SHA-256, a draft, an APK elsewhere, or junk → nothing to offer', () => {
    expect(parseRelease(prod, 'debug')).toBeUndefined(); // no quickchess-debug.apk
    expect(
      parseRelease({ ...prod, assets: [{ ...prod.assets[0], digest: null }] }, 'release'),
    ).toBeUndefined();
    expect(parseRelease({ ...prod, draft: true }, 'release')).toBeUndefined();
    expect(
      parseRelease(
        {
          ...prod,
          assets: [{ ...prod.assets[0], browser_download_url: 'https://evil.test/a.apk' }],
        },
        'release',
      ),
    ).toBeUndefined();
    expect(parseRelease({ message: 'Not Found' }, 'release')).toBeUndefined();
  });
});

describe('channels and versions', () => {
  it('debug builds follow the debug release', () => {
    expect(channelFor('1.0.27-debug')).toBe('debug');
    expect(channelFor('1.0.3')).toBe('release');
  });

  it('isNewer compares with the installed version', () => {
    const release = parseRelease(prod, 'release')!;
    expect(isNewer(release, '1.0.2')).toBe(true);
    expect(isNewer(release, '1.0.3')).toBe(false);
    expect(isNewer(release, '1.0.4')).toBe(false);
  });
});

describe('the 6-hour throttle', () => {
  const now = 1_800_000_000_000;
  it('due when never checked, or 6 hours ago', () => {
    expect(isAutoCheckDue(undefined, now)).toBe(true);
    expect(isAutoCheckDue(now - AUTO_CHECK_EVERY_MS, now)).toBe(true);
  });
  it('not due within 6 hours', () => {
    expect(isAutoCheckDue(now - AUTO_CHECK_EVERY_MS + 1000, now)).toBe(false);
  });
  it('a clock set back (checked "in the future") → due', () => {
    expect(isAutoCheckDue(now + 60_000, now)).toBe(true);
  });
});
