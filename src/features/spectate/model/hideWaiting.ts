/**
 * The Spectate list's "Hide waiting games" switch (#203), remembered on this device
 * (`quickchess.spectate.hideWaiting`). On unless it was turned off here.
 */
export const HIDE_WAITING_KEY = 'quickchess.spectate.hideWaiting';

export function readHideWaiting(storage = safeStorage()): boolean {
  try {
    return storage?.getItem(HIDE_WAITING_KEY) !== 'false';
  } catch {
    return true;
  }
}

export function saveHideWaiting(hide: boolean, storage = safeStorage()): void {
  try {
    storage?.setItem(HIDE_WAITING_KEY, String(hide));
  } catch {
    // Storage full or disabled (private mode): the choice just isn't remembered.
  }
}

/** localStorage, or undefined where it can't be used (disabled, or not a browser). */
function safeStorage(): Storage | undefined {
  try {
    return typeof localStorage === 'undefined' ? undefined : localStorage;
  } catch {
    return undefined;
  }
}
