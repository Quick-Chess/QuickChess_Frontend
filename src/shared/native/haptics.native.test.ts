/** The vibration adapter inside the app (#73, #116): Capacitor Haptics with the right feel. */
import { describe, expect, it, vi } from 'vitest';

vi.mock('../lib/platform.ts', () => ({ isNativeApp: () => true }));

const Haptics = { impact: vi.fn(async () => {}), notification: vi.fn(async () => {}) };
vi.mock('@capacitor/haptics', () => ({
  Haptics,
  ImpactStyle: { Light: 'LIGHT', Medium: 'MEDIUM' },
  NotificationType: { Warning: 'WARNING', Success: 'SUCCESS', Error: 'ERROR' },
}));

const { canVibrate, vibrate } = await import('./haptics.ts');

describe('haptics in the app', () => {
  it('can always vibrate', () => {
    expect(canVibrate()).toBe(true);
  });

  it.each([
    ['light', 'impact', { style: 'LIGHT' }],
    ['medium', 'impact', { style: 'MEDIUM' }],
    ['warning', 'notification', { type: 'WARNING' }],
    ['success', 'notification', { type: 'SUCCESS' }],
    ['error', 'notification', { type: 'ERROR' }],
  ] as const)('%s → Haptics.%s(%o)', async (kind, method, options) => {
    await vibrate(kind);
    expect(Haptics[method]).toHaveBeenLastCalledWith(options);
  });
});
