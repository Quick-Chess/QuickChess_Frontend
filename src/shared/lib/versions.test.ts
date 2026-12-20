import { describe, expect, it } from 'vitest';
import { compareVersions, findVersion } from './versions.ts';

describe('compareVersions (#76)', () => {
  it('compares number by number', () => {
    expect(compareVersions('1.10.0', '1.9.0')).toBeGreaterThan(0);
    expect(compareVersions('1.0.3', '1.0.12')).toBeLessThan(0);
    expect(compareVersions('2.0.0', '2.0.0')).toBe(0);
  });

  it('ignores a suffix such as -debug', () => {
    expect(compareVersions('1.0.31-debug', '1.0.31')).toBe(0);
    expect(compareVersions('1.0.32', '1.0.31-debug')).toBeGreaterThan(0);
  });
});

describe('findVersion', () => {
  it('finds x.y.z in a release title or tag', () => {
    expect(findVersion('QuickChess for Android 1.0.3')).toBe('1.0.3');
    expect(findVersion('QuickChess Dev 1.0.27 (debug, main)')).toBe('1.0.27');
    expect(findVersion('android-v1.0.3')).toBe('1.0.3');
    expect(findVersion('android-debug-latest')).toBeUndefined();
  });
});
