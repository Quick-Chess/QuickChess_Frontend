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
      'This game is no longer live (the rematch time is over).',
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
