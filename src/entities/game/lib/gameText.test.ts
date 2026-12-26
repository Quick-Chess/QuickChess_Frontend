import { describe, expect, it } from 'vitest';
import { sampleGame } from '../../../test/helpers.tsx';
import {
  isCheck,
  youAreInCheck,
  resultHeadline,
  resultReason,
  spectatorHeadline,
  spectatorStatusText,
  statusText,
  timeControlText,
} from './gameText.ts';

describe('resultReason (one short sentence; never who won)', () => {
  it('nothing before the end', () => {
    expect(resultReason(null, 'white')).toBe('');
  });

  it('the player who caused the ending is "You" or their color', () => {
    expect(resultReason({ winner: 'black', reason: 'no_first_move' }, 'black')).toBe(
      "White didn't make a move.",
    );
    expect(resultReason({ winner: 'black', reason: 'no_first_move' }, 'white')).toBe(
      "You didn't make a move.",
    );
    expect(resultReason({ winner: 'white', reason: 'resignation' }, 'white')).toBe(
      'Black resigned.',
    );
    expect(resultReason({ winner: 'white', reason: 'timeout' }, 'black')).toBe(
      'You ran out of time.',
    );
    expect(resultReason({ winner: 'white', reason: 'disconnected' }, 'white')).toBe(
      'Black left the game.',
    );
    expect(resultReason({ winner: 'white', reason: 'disconnected' }, 'black')).toBe(
      'You were away for over 1 minute.',
    );
    expect(resultReason({ winner: 'white', reason: 'checkmate' }, 'black')).toBe('Checkmate.');
  });

  it('draws', () => {
    expect(resultReason({ winner: null, reason: 'draw_agreed' }, 'white')).toBe(
      'Both players agreed.',
    );
    expect(resultReason({ winner: null, reason: 'stalemate' }, 'white')).toBe(
      'Stalemate: no legal moves left.',
    );
    expect(resultReason({ winner: null, reason: 'timeout' }, 'black')).toBe(
      'Out of time, with no way left to checkmate.',
    );
  });
});

describe('statusText', () => {
  it('waiting, your move, their move', () => {
    expect(statusText(sampleGame({ status: 'waiting', black: null }), 'white')).toBe(
      'Waiting for an opponent. Send them the link.',
    );
    expect(statusText(sampleGame(), 'white')).toBe('Your move.');
    expect(statusText(sampleGame(), 'black')).toBe('White to move.');
  });

  it('check, for the side in check and for the other side', () => {
    const game = sampleGame({
      turn: 'black',
      moves: [{ color: 'white', from: 'f1', to: 'b5', san: 'Bb5+', clockMsLeft: 600_000 }],
    });
    expect(isCheck(game)).toBe(true);
    expect(statusText(game, 'black')).toBe('Check! Your king is attacked. Your move.');
    // The player who gave check gets no warning, just whose move it is.
    expect(statusText(game, 'white')).toBe('Black to move.');
    expect(youAreInCheck(game, 'black')).toBe(true);
    expect(youAreInCheck(game, 'white')).toBe(false);
  });

  it('checkmate is not shown as "check" (the game is over)', () => {
    const game = sampleGame({
      status: 'finished',
      result: { winner: 'black', reason: 'checkmate' },
      moves: [{ color: 'black', from: 'd8', to: 'h4', san: 'Qh4#', clockMsLeft: 600_000 }],
    });
    expect(isCheck(game)).toBe(false);
    expect(statusText(game, 'white')).toBe('You lost. Checkmate.');
  });
});

describe('game-over panel texts', () => {
  it('headline from your side', () => {
    expect(resultHeadline({ winner: 'white', reason: 'resignation' }, 'white')).toBe('You won');
    expect(resultHeadline({ winner: 'white', reason: 'resignation' }, 'black')).toBe('You lost');
    expect(resultHeadline({ winner: null, reason: 'stalemate' }, 'black')).toBe('Draw');
  });
});

describe('an aborted bot game (#58, backend #61): no result, not counted', () => {
  const aborted = (abortedBecause?: 'engine_failure' | 'no_first_move') =>
    ({ winner: null, reason: 'aborted', ...(abortedBecause && { abortedBecause }) }) as const;

  it('the headline is not "Draw"', () => {
    expect(resultHeadline(aborted('engine_failure'), 'white')).toBe('Game aborted');
  });

  it('live games say why; saved games keep the reason alone', () => {
    expect(resultReason(aborted('engine_failure'), 'white')).toBe(
      "The computer had a problem, so this game won't count.",
    );
    expect(resultReason(aborted('no_first_move'), 'black')).toBe(
      "The opening move wasn't played in time, so this game won't count.",
    );
    expect(resultReason(aborted(), 'white')).toBe("This game won't count.");
  });
});

describe('for a spectator (backend #201): by colour, never "you"', () => {
  it('whose move, check, waiting', () => {
    expect(spectatorStatusText(sampleGame())).toBe('White to move.');
    expect(spectatorStatusText(sampleGame({ turn: 'black' }))).toBe('Black to move.');
    expect(spectatorStatusText(sampleGame({ status: 'waiting' }))).toBe('Waiting for an opponent.');
    const check = { color: 'white', from: 'd1', to: 'h5', san: 'Qh5+', clockMsLeft: 1 } as const;
    expect(spectatorStatusText(sampleGame({ turn: 'black', moves: [check] }))).toBe(
      'Black to move. Check!',
    );
  });

  it('the result: who won and why', () => {
    const finished = (result: Parameters<typeof spectatorHeadline>[0]) =>
      spectatorStatusText(sampleGame({ status: 'finished', result }));
    expect(finished({ winner: 'black', reason: 'resignation' })).toBe('Black won. White resigned.');
    expect(finished({ winner: 'white', reason: 'disconnected' })).toBe(
      'White won. Black left the game.',
    );
    expect(finished({ winner: null, reason: 'stalemate' })).toBe(
      'Draw. Stalemate: no legal moves left.',
    );
    expect(spectatorHeadline({ winner: null, reason: 'aborted' })).toBe('Game aborted');
  });

  it('resultReason never says "You" without a colour of yours', () => {
    expect(resultReason({ winner: 'white', reason: 'no_first_move' }, null)).toBe(
      "Black didn't make a move.",
    );
  });
});

describe('timeControlText', () => {
  it('minutes, and the increment when there is one', () => {
    expect(timeControlText({ initialMs: 600_000, incrementMs: 0 })).toBe('10 min');
    expect(timeControlText({ initialMs: 180_000, incrementMs: 2_000 })).toBe('3 min + 2 s');
  });
});
