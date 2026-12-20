/** Sound + vibration for game events (GitHub issue #73). */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  playSound: vi.fn(),
  vibrate: vi.fn(async () => {}),
  canVibrate: vi.fn(() => true),
}));
vi.mock('./sounds.ts', () => ({ playSound: mocks.playSound }));
vi.mock('../native/haptics.ts', () => ({ vibrate: mocks.vibrate, canVibrate: mocks.canVibrate }));

const { feedback, vibrationSetting } = await import('./feedback.ts');

beforeEach(() => {
  localStorage.clear();
  mocks.canVibrate.mockReturnValue(true);
});
afterEach(() => vi.clearAllMocks());

describe('feedback', () => {
  it.each([
    ['move', 'move', 'light'],
    ['capture', 'capture', 'medium'],
    ['check', 'check', 'warning'],
    ['start', 'start', 'medium'],
    ['attention', 'check', 'warning'],
  ] as const)('%s → sound %s and a %s vibration', (event, sound, haptic) => {
    feedback[event]();
    expect(mocks.playSound).toHaveBeenCalledWith(sound);
    expect(mocks.vibrate).toHaveBeenCalledWith(haptic);
  });

  it.each([
    ['win', 'win', 'success'],
    ['loss', 'lose', 'error'],
    ['draw', 'draw', 'warning'],
  ] as const)('end(%s) → sound %s, vibration %s', (result, sound, haptic) => {
    feedback.end(result);
    expect(mocks.playSound).toHaveBeenCalledWith(sound);
    expect(mocks.vibrate).toHaveBeenCalledWith(haptic);
  });

  it('a refused move buzzes without a sound', () => {
    feedback.refused();
    expect(mocks.playSound).not.toHaveBeenCalled();
    expect(mocks.vibrate).toHaveBeenCalledWith('error');
  });

  it('Vibration off (stored on the device) → sounds only', () => {
    vibrationSetting.set(false);
    expect(localStorage.getItem('quickchess.vibration')).toBe('0');
    feedback.move();
    expect(mocks.playSound).toHaveBeenCalledWith('move');
    expect(mocks.vibrate).not.toHaveBeenCalled();
    vibrationSetting.set(true);
    expect(vibrationSetting.get()).toBe(true);
  });

  it('a device that cannot vibrate (iPhone web) → no vibration call, no error', () => {
    mocks.canVibrate.mockReturnValue(false);
    expect(() => feedback.check()).not.toThrow();
    expect(mocks.vibrate).not.toHaveBeenCalled();
  });

  it('a failing vibration never breaks the game', async () => {
    mocks.vibrate.mockRejectedValueOnce(new Error('plugin missing'));
    expect(() => feedback.move()).not.toThrow();
  });
});
