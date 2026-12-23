/** Small shared pieces (#117): query keys, result sentences, the upgrade notice, the platform. */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { resultReason } from '../../entities/game/index.ts';
import { botKeys, gameKeys } from '../../entities/game/api/queryKeys.ts';
import {
  getUpgradeRequired,
  readUpgradeDetails,
  reportUpgradeRequired,
  resetUpgradeRequired,
  subscribeUpgradeRequired,
} from './upgradeRequired.ts';

const capacitor = vi.hoisted(() => ({ native: false, platform: 'web' }));
vi.mock('@capacitor/core', () => ({
  Capacitor: { isNativePlatform: () => capacitor.native, getPlatform: () => capacitor.platform },
}));
const platform = await import('./platform.ts');

afterEach(() => {
  resetUpgradeRequired();
  vi.unstubAllGlobals();
  Object.assign(capacitor, { native: false, platform: 'web' });
});

describe('query keys', () => {
  it('every games key starts with "games", so one invalidation refreshes them all', () => {
    expect(gameKeys.current()).toEqual(['games', 'current']);
    expect(gameKeys.pastList({ result: 'win', page: 2 })).toEqual([
      'games',
      'past',
      'list',
      { result: 'win', opponent: 'all', page: 2 },
    ]);
    expect(gameKeys.pastList({ result: 'all', page: 1, opponent: 'bot' })).toEqual([
      'games',
      'past',
      'list',
      { result: 'all', opponent: 'bot', page: 1 },
    ]);
    expect(gameKeys.past('AbCd2345')).toEqual(['games', 'past', 'AbCd2345']);
    expect(gameKeys.stats()).toEqual(['games', 'stats']);
    // Two records (#58); stats() is their common prefix.
    expect(gameKeys.stats('human')).toEqual(['games', 'stats', 'human']);
    expect(gameKeys.stats('bot')).toEqual(['games', 'stats', 'bot']);
  });

  it('the bot catalogue has its own key (not invalidated with games)', () => {
    expect(botKeys.catalog()).toEqual(['bots', 'catalog']);
  });
});

describe('result sentences', () => {
  it.each([
    ['stalemate', 'Stalemate: no legal moves left.'],
    ['insufficient_material', 'Not enough pieces left to checkmate.'],
    ['threefold_repetition', 'The same position came up three times.'],
    ['fifty_move_rule', '50 moves without a capture or a pawn move.'],
  ] as const)('%s → "%s"', (reason, text) => {
    expect(resultReason({ winner: null, reason }, 'white')).toBe(text);
  });
});

describe('the "update required" notice', () => {
  it('a second identical report does not notify again; a new download link is kept', () => {
    const listener = vi.fn();
    const stop = subscribeUpgradeRequired(listener);
    reportUpgradeRequired({ minVersion: '1.0.9', downloadUrl: 'https://x/a.apk' });
    reportUpgradeRequired({ minVersion: '1.0.9', downloadUrl: 'https://x/a.apk' });
    expect(listener).toHaveBeenCalledTimes(1);
    reportUpgradeRequired({ minVersion: '1.1.0' }); // keeps the link it already had
    expect(getUpgradeRequired()).toEqual({ minVersion: '1.1.0', downloadUrl: 'https://x/a.apk' });
    stop();
    reportUpgradeRequired({ minVersion: '1.2.0' });
    expect(listener).toHaveBeenCalledTimes(2);
  });

  it('reads only well-formed details from the server; links must be https', () => {
    expect(readUpgradeDetails(undefined)).toBeUndefined();
    expect(readUpgradeDetails('1.0.9')).toBeUndefined();
    expect(readUpgradeDetails({ minVersion: '' })).toBeUndefined();
    expect(readUpgradeDetails({ minVersion: 9 })).toBeUndefined();
    expect(readUpgradeDetails({ minVersion: '1.0.9', downloadUrl: 'http://x/a.apk' })).toEqual({
      minVersion: '1.0.9',
      downloadUrl: undefined,
    });
    expect(readUpgradeDetails({ minVersion: '1.0.9', downloadUrl: 'https://x/a.apk' })).toEqual({
      minVersion: '1.0.9',
      downloadUrl: 'https://x/a.apk',
    });
  });
});

describe('platform', () => {
  it('the Android app', () => {
    Object.assign(capacitor, { native: true, platform: 'android' });
    expect(platform.isNativeApp()).toBe(true);
    expect(platform.isAndroid()).toBe(true);
    expect(platform.isStandalonePwa()).toBe(false);
    expect(platform.isAndroidBrowser()).toBe(false);
    expect(platform.isIosBrowser()).toBe(false);
  });

  it('the Home Screen app: iOS standalone, or display-mode standalone', () => {
    vi.stubGlobal('navigator', { ...navigator, standalone: true });
    expect(platform.isStandalonePwa()).toBe(true);
    vi.stubGlobal('navigator', { ...navigator, standalone: undefined });
    vi.stubGlobal('matchMedia', () => ({ matches: true }));
    expect(platform.isStandalonePwa()).toBe(true);
    vi.stubGlobal('matchMedia', () => ({ matches: false }));
    expect(platform.isStandalonePwa()).toBe(false);
  });

  it.each([
    ['iPhone', 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X)', 0, true],
    ['iPad (desktop mode)', 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15)', 5, true],
    ['a Mac', 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15)', 0, false],
    ['Android Chrome', 'Mozilla/5.0 (Linux; Android 15) Chrome/130', 5, false],
  ])('%s → iOS browser: %s', (_name, userAgent, maxTouchPoints, ios) => {
    vi.stubGlobal('navigator', { ...navigator, userAgent, maxTouchPoints });
    expect(platform.isIosBrowser()).toBe(ios);
    expect(platform.isAndroidBrowser()).toBe(/Android/.test(userAgent));
  });
});
