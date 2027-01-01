/**
 * Errors → one sentence for the player. The one place for these texts (before #47 they were in
 * games.ts, gameText.ts and several pages).
 *
 * Takes an ApiError (HTTP) or the game socket's error message ({ code, message }). A few
 * backend codes get the app's own sentence; otherwise the server's `message`, which is written
 * for players. Branch on `code`, never on message text.
 */
import { ApiError } from '../api/ApiError.ts';

export const GENERIC_ERROR = 'Something went wrong. Please try again.';

/**
 * Where the error happened, when a code means different things:
 *   request  an HTTP call (default): GAME_NOT_FOUND = the id you entered isn't a live game
 *   action   an action in a live game (socket): GAME_NOT_FOUND = the game has left server memory
 */
export type ErrorContext = 'request' | 'action';

const TEXTS: Record<ErrorContext, Record<string, string>> = {
  request: {
    GAME_NOT_FOUND: 'No live game with this ID.',
    GAME_FULL: 'This game already has two players.',
    INVALID_RESPONSE: GENERIC_ERROR,
    // Verifying an email (#215). After 3 wrong tries a code stops working, even typed correctly.
    INVALID_OTP: "That code isn't right. Check it, or send a new one.",
    OTP_EXPIRED: 'This code has expired. Send a new one.',
    TOO_MANY_ATTEMPTS: 'Too many wrong tries. Send a new code.',
    // Games against the computer (#58). BOT_BUSY adds the wait when the server gives one.
    BOT_BUSY: 'The computer is busy with other games. Try again in a moment.',
    BOT_UNAVAILABLE: "Games against the computer aren't available right now.",
    // One game per player (backend #175); toUserMessage picks the sentence by details.status.
    GAME_IN_PROGRESS: 'You already have a game. Finish it first.',
  },
  action: {
    NOT_YOUR_TURN: "It's your opponent's turn.",
    GAME_OVER: 'The game is over.',
    GAME_NOT_ACTIVE: 'The game has not started yet: waiting for an opponent.',
    GAME_NOT_FOUND: 'This game is no longer live.',
    // Bot games (#58, backend #94).
    TAKEBACK_NOT_AVAILABLE: 'There is no move of yours to take back.',
    TAKEBACK_TOO_SOON: 'One takeback per second. Try again.',
    NOT_A_BOT_GAME: 'Takebacks and hints are only for games against the computer.',
    NO_DRAW_IN_BOT_GAME: 'Draw offers are only for games between people.',
    // Hints (#128, backend #142). HINT_NOT_AVAILABLE: the server's message says why.
    HINT_LIMIT_REACHED: "You've used all your hints in this game.",
  },
};

interface CodedError {
  code: string;
  message: string;
}

function isCoded(error: unknown): error is CodedError {
  return (
    !!error &&
    typeof error === 'object' &&
    typeof (error as CodedError).code === 'string' &&
    typeof (error as CodedError).message === 'string'
  );
}

export interface ToUserMessageOptions {
  context?: ErrorContext;
  /** For errors that aren't from the backend (a bug, an exception). Default: GENERIC_ERROR. */
  fallback?: string;
  /** VALIDATION_ERROR: show the first field's problem (e.g. "Enter a valid email"). */
  preferFieldError?: boolean;
}

/** The app's own sentence for a backend code, or `fallback` (default: the generic text). */
export function messageForCode(
  code: string,
  context: ErrorContext = 'request',
  fallback = GENERIC_ERROR,
): string {
  return TEXTS[context][code] ?? fallback;
}

export function toUserMessage(error: unknown, options: ToUserMessageOptions = {}): string {
  const { context = 'request', fallback = GENERIC_ERROR, preferFieldError = false } = options;
  if (!isCoded(error)) return fallback;
  if (preferFieldError && error instanceof ApiError) {
    const firstField = Object.values(error.fieldErrors)[0];
    if (firstField) return firstField;
  }
  if (error instanceof ApiError && error.code === 'GAME_IN_PROGRESS' && context === 'request') {
    const status = (error.details as { status?: unknown } | undefined)?.status;
    if (status === 'waiting')
      return 'You already have a game waiting for an opponent. Cancel it first.';
    if (status === 'active') return "You're already playing a game. Finish it first.";
  }
  if (error instanceof ApiError && error.code === 'BOT_BUSY' && error.retryAfterSeconds) {
    return `The computer is busy with other games. Try again in ${error.retryAfterSeconds} s.`;
  }
  return TEXTS[context][error.code] ?? error.message;
}
