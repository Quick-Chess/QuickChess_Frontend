/**
 * An on/off setting kept on this device (localStorage), shared live by every component and tab.
 * Used for Sound and Vibration (GitHub issue #73).
 */
import { useSyncExternalStore } from 'react';

export interface DeviceSetting {
  get(): boolean;
  set(on: boolean): void;
  /** The setting as React state. */
  use(): boolean;
}

/**
 * `key` holds "1" for on or "0" for off; missing means `defaultOn`. (Sound keeps its older
 * "quickchess.muted" key, inverted: see sounds.ts.)
 */
export function deviceSetting(key: string, defaultOn: boolean, inverted = false): DeviceSetting {
  const listeners = new Set<() => void>();
  const read = (): boolean => {
    const stored = safeGet(key);
    if (stored === null) return defaultOn;
    const flag = stored === '1';
    return inverted ? !flag : flag;
  };
  const subscribe = (listener: () => void) => {
    listeners.add(listener);
    const onStorage = (event: StorageEvent) => {
      if (event.key === key) listener();
    };
    window.addEventListener('storage', onStorage); // another tab changed it
    return () => {
      listeners.delete(listener);
      window.removeEventListener('storage', onStorage);
    };
  };
  return {
    get: read,
    set(on) {
      const flag = inverted ? !on : on;
      if (inverted && !flag) safeRemove(key);
      else safeSet(key, flag ? '1' : '0');
      listeners.forEach((listener) => listener());
    },
    // oxlint-disable-next-line react-hooks/rules-of-hooks -- a hook factory: `use` is the hook
    use: () => useSyncExternalStore(subscribe, read, () => defaultOn),
  };
}

function safeGet(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null; // storage disabled (private mode on some browsers)
  }
}
function safeSet(key: string, value: string) {
  try {
    localStorage.setItem(key, value);
  } catch {
    // not saved; the setting still applies until the page closes
  }
}
function safeRemove(key: string) {
  try {
    localStorage.removeItem(key);
  } catch {
    // ignore
  }
}
