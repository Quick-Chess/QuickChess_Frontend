import { describe, expect, it } from 'vitest';
import { decideBack, EXIT_WINDOW_MS, type BackState } from './backButton.ts';

const base: BackState = {
  path: '/past-games',
  overlayOpen: false,
  canGoBack: true,
  now: 10_000,
  exitHintAt: 0,
};

describe('decideBack', () => {
  it('an open dialog is closed first, wherever you are', () => {
    expect(decideBack({ ...base, overlayOpen: true })).toBe('close-overlay');
    expect(decideBack({ ...base, path: '/lobby', overlayOpen: true })).toBe('close-overlay');
  });

  it('on a start screen: the first press shows the hint, a second within 2 s exits', () => {
    const lobby = { ...base, path: '/lobby' };
    expect(decideBack(lobby)).toBe('show-exit-hint');
    expect(decideBack({ ...lobby, exitHintAt: 10_000 - EXIT_WINDOW_MS + 1 })).toBe('exit');
    expect(decideBack({ ...lobby, exitHintAt: 10_000 - EXIT_WINDOW_MS })).toBe('show-exit-hint');
    expect(decideBack({ ...base, path: '/' })).toBe('show-exit-hint');
  });

  it('elsewhere: back through the history, or to the start screen without history', () => {
    expect(decideBack(base)).toBe('back');
    expect(decideBack({ ...base, path: '/game/AbCd2345' })).toBe('back');
    expect(decideBack({ ...base, canGoBack: false })).toBe('home');
  });
});
