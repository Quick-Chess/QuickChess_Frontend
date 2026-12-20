/**
 * The Android back button (or back gesture), decided without touching Capacitor so the rules
 * are easy to test. The listener itself is in ./app.ts.
 *
 * 1. A dialog or the game-over panel is open → close it (like Escape).
 * 2. On a start screen (the lobby, or the login page when logged out):
 *    - the first press shows "Press back again to exit";
 *    - a second press within 2 s closes the app.
 * 3. Anywhere else with in-app history → go back. Leaving a game goes through the game's own
 *    leave guard (it blocks the navigation and asks), exactly as in a browser.
 * 4. Opened straight on an inner screen (no history) → go to the start screen.
 */

/** The screens where Back leaves the app instead of going somewhere. */
export const START_PATHS = new Set(['/', '/lobby']);

/** How long the "Press back again to exit" hint waits for the second press. */
export const EXIT_WINDOW_MS = 2000;

export interface BackState {
  path: string;
  overlayOpen: boolean;
  canGoBack: boolean;
  now: number;
  /** When the exit hint was last shown (0 = never). */
  exitHintAt: number;
}

export type BackAction = 'close-overlay' | 'show-exit-hint' | 'exit' | 'back' | 'home';

export function decideBack(state: BackState): BackAction {
  if (state.overlayOpen) return 'close-overlay';
  if (START_PATHS.has(state.path)) {
    return state.now - state.exitHintAt < EXIT_WINDOW_MS ? 'exit' : 'show-exit-hint';
  }
  return state.canGoBack ? 'back' : 'home';
}

/** The open dialog on top, if any (our Dialog, AlertDialog and the game-over panel). */
export function topOverlay(doc: Document = document): HTMLElement | null {
  const open = doc.querySelectorAll<HTMLElement>('[role="dialog"], [role="alertdialog"]');
  return open.length > 0 ? open[open.length - 1]! : null;
}

/** Closes a dialog the way a keyboard user would: Escape on the dialog. */
export function closeOverlay(overlay: HTMLElement): void {
  overlay.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
}
