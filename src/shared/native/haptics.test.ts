/** The vibration adapter on the website (GitHub issue #73): navigator.vibrate where it exists. */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { canVibrate, vibrate } from './haptics.ts';

vi.mock('../lib/platform.ts', () => ({ isNativeApp: () => false }));

afterEach(() => {
  vi.unstubAllGlobals();
  delete (navigator as { vibrate?: unknown }).vibrate;
});

describe('haptics on the website', () => {
  it('no vibration API (iPhone) → canVibrate false, vibrate does nothing', async () => {
    delete (navigator as { vibrate?: unknown }).vibrate;
    expect(canVibrate()).toBe(false);
    await expect(vibrate('light')).resolves.toBeUndefined();
  });

  it('Android browser → navigator.vibrate with the pattern', async () => {
    const spy = vi.fn(() => true);
    Object.defineProperty(navigator, 'vibrate', { value: spy, configurable: true });
    expect(canVibrate()).toBe(true);
    await vibrate('error');
    expect(spy).toHaveBeenCalledWith([80, 40, 80]);
  });

  it('a browser that throws (no tap yet) → swallowed', async () => {
    Object.defineProperty(navigator, 'vibrate', {
      value: () => {
        throw new Error('blocked');
      },
      configurable: true,
    });
    await expect(vibrate('light')).resolves.toBeUndefined();
  });
});
