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
  },
  action: {
    NOT_YOUR_TURN: "It's your opponent's turn.",
    GAME_OVER: 'The game is over.',
    GAME_NOT_ACTIVE: 'The game has not started yet: waiting for an opponent.',
    GAME_NOT_FOUND: 'This game is no longer live (the rematch time is over).',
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
  return TEXTS[context][error.code] ?? error.message;
}
