/** A yes/no setting saved on this device (#116): defaults, storage, other tabs, no storage. */
import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { deviceSetting } from './deviceSetting.ts';

beforeEach(() => localStorage.clear());
afterEach(() => vi.restoreAllMocks());

describe('deviceSetting', () => {
  it('starts at its default until set, then remembers the choice', () => {
    const setting = deviceSetting('test.on', true);
    expect(setting.get()).toBe(true);
    setting.set(false);
    expect(localStorage.getItem('test.on')).toBe('0');
    expect(setting.get()).toBe(false);
    setting.set(true);
    expect(localStorage.getItem('test.on')).toBe('1');
    expect(deviceSetting('test.on', false).get()).toBe(true); // read back by a new instance
  });

  it('inverted ("1" means off): turning it on removes the key', () => {
    const setting = deviceSetting('test.muted', true, true);
    setting.set(false);
    expect(localStorage.getItem('test.muted')).toBe('1');
    expect(setting.get()).toBe(false);
    setting.set(true);
    expect(localStorage.getItem('test.muted')).toBeNull();
    expect(setting.get()).toBe(true);
  });

  it('as React state: re-renders on set and when another tab changes it', () => {
    const setting = deviceSetting('test.tab', false);
    const { result, unmount } = renderHook(() => setting.use());
    expect(result.current).toBe(false);

    act(() => setting.set(true));
    expect(result.current).toBe(true);

    localStorage.setItem('test.tab', '0'); // another tab
    act(() => {
      window.dispatchEvent(new StorageEvent('storage', { key: 'test.other' }));
    });
    expect(result.current).toBe(true); // another key: ignored
    act(() => {
      window.dispatchEvent(new StorageEvent('storage', { key: 'test.tab' }));
    });
    expect(result.current).toBe(false);

    unmount();
    const remove = vi.spyOn(window, 'removeEventListener');
    renderHook(() => setting.use()).unmount();
    expect(remove).toHaveBeenCalledWith('storage', expect.any(Function));
  });

  it('storage disabled (private mode): defaults apply and setting it never throws', () => {
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('denied');
    });
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('denied');
    });
    vi.spyOn(Storage.prototype, 'removeItem').mockImplementation(() => {
      throw new Error('denied');
    });
    const plain = deviceSetting('test.denied', true);
    const inverted = deviceSetting('test.denied2', true, true);
    expect(plain.get()).toBe(true);
    expect(() => plain.set(false)).not.toThrow();
    expect(() => inverted.set(true)).not.toThrow();
    expect(() => inverted.set(false)).not.toThrow();
  });
});
