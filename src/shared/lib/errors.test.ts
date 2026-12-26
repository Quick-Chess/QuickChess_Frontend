import { describe, expect, it } from 'vitest';
import { ApiError } from '../api/ApiError.ts';
import { GENERIC_ERROR, messageForCode, toUserMessage } from './errors.ts';

describe('toUserMessage', () => {
  it("a request's known codes get the app's sentence; others keep the server's message", () => {
    expect(toUserMessage(new ApiError(404, 'GAME_NOT_FOUND', 'x'))).toBe(
      'No live game with this ID.',
    );
    expect(toUserMessage(new ApiError(409, 'GAME_FULL', 'x'))).toBe(
      'This game already has two players.',
    );
    expect(toUserMessage(new ApiError(429, 'RATE_LIMITED', 'Slow down a little.'))).toBe(
      'Slow down a little.',
    );
  });

  it('game actions (socket errors) have their own sentences', () => {
    const action = { context: 'action' } as const;
    expect(toUserMessage({ code: 'NOT_YOUR_TURN', message: 'x' }, action)).toBe(
      "It's your opponent's turn.",
    );
    expect(toUserMessage({ code: 'GAME_NOT_FOUND', message: 'x' }, action)).toBe(
      'This game is no longer live.',
    );
    expect(toUserMessage({ code: 'ILLEGAL_MOVE', message: 'e2-e5 is not legal' }, action)).toBe(
      'e2-e5 is not legal',
    );
  });

  it('a wrong answer from the server or a bug → the generic text (or the fallback)', () => {
    expect(toUserMessage(new ApiError(200, 'INVALID_RESPONSE', 'internal detail'))).toBe(
      GENERIC_ERROR,
    );
    expect(toUserMessage(new TypeError('x is undefined'))).toBe(GENERIC_ERROR);
    expect(toUserMessage(undefined, { fallback: 'Could not load.' })).toBe('Could not load.');
  });

  it('preferFieldError: the first field problem says more than the message', () => {
    const error = new ApiError(400, 'VALIDATION_ERROR', 'Invalid', { login: 'Enter a username' });
    expect(toUserMessage(error, { preferFieldError: true })).toBe('Enter a username');
    expect(toUserMessage(error)).toBe('Invalid');
  });
});

describe('messageForCode', () => {
  it("the app's sentence for a code, or the fallback", () => {
    expect(messageForCode('GAME_NOT_FOUND')).toBe('No live game with this ID.');
    expect(messageForCode('SOMETHING_ELSE', 'request', 'x')).toBe('x');
  });
});

describe('games against the computer (#58)', () => {
  it.each([
    ['BOT_UNAVAILABLE', "Games against the computer aren't available right now."],
    ['BOT_BUSY', 'The computer is busy with other games. Try again in a moment.'],
  ])('starting one: %s', (code, text) => {
    expect(toUserMessage(new ApiError(503, code, 'server text'))).toBe(text);
  });

  it('GAME_IN_PROGRESS (backend #175): by the status of your game; without one, in general', () => {
    const refused = (details?: unknown) =>
      new ApiError(409, 'GAME_IN_PROGRESS', 'server text', {}, { details });
    expect(toUserMessage(refused({ gameId: 'A', status: 'waiting' }))).toBe(
      'You already have a game waiting for an opponent. Cancel it first.',
    );
    expect(toUserMessage(refused({ gameId: 'A', status: 'active' }))).toBe(
      "You're already playing a game. Finish it first.",
    );
    expect(toUserMessage(refused())).toBe('You already have a game. Finish it first.');
  });

  it('BOT_BUSY says how long to wait when the server sends Retry-After', () => {
    const busy = new ApiError(503, 'BOT_BUSY', 'server text', {}, { retryAfterSeconds: 30 });
    expect(toUserMessage(busy)).toBe('The computer is busy with other games. Try again in 30 s.');
  });

  it.each([
    ['TAKEBACK_NOT_AVAILABLE', 'There is no move of yours to take back.'],
    ['TAKEBACK_TOO_SOON', 'One takeback per second. Try again.'],
    ['NOT_A_BOT_GAME', 'Takebacks and hints are only for games against the computer.'],
    ['NO_DRAW_IN_BOT_GAME', 'Draw offers are only for games between people.'],
    ['HINT_LIMIT_REACHED', "You've used all your hints in this game."],
  ])('in the game: %s', (code, text) => {
    expect(toUserMessage({ code, message: 'server text' }, { context: 'action' })).toBe(text);
  });
});
