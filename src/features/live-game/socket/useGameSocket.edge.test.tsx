/**
 * The game connection's rarer paths (#117): an expired session renewed (or refused, or offline),
 * the app too old without a version, opponent presence and server errors, every action's
 * message, and actions while reconnecting.
 */
import { act, render, screen } from '@testing-library/react';
import { useEffect } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { apiClient } from '../../../shared/api/index.ts';
import { ApiError } from '../../../shared/api/ApiError.ts';
import { getUpgradeRequired, resetUpgradeRequired } from '../../../shared/lib/upgradeRequired.ts';
import { useGameSocket } from './useGameSocket.ts';

class FakeWebSocket {
  static OPEN = 1;
  static all: FakeWebSocket[] = [];
  readyState = FakeWebSocket.OPEN;
  sent: unknown[] = [];
  private listeners = new Map<string, ((event: Record<string, unknown>) => void)[]>();
  readonly url: string;
  constructor(url: string) {
    this.url = url;
    FakeWebSocket.all.push(this);
  }
  addEventListener(type: string, cb: (event: Record<string, unknown>) => void) {
    this.listeners.set(type, [...(this.listeners.get(type) ?? []), cb]);
  }
  send(data: string) {
    this.sent.push(JSON.parse(data));
  }
  close() {}
  emit(type: string, event: Record<string, unknown> = {}) {
    for (const cb of this.listeners.get(type) ?? []) cb(event);
  }
  receive(message: unknown) {
    this.emit('message', { data: JSON.stringify(message) });
  }
  drop(code: number, reason = '') {
    this.readyState = 3;
    this.emit('close', { code, reason });
  }
}
const latest = () => FakeWebSocket.all.at(-1)!;

const onAuthFailed = vi.fn();
/** The hook's latest result, for calling its actions from the tests. */
const probe: { socket?: ReturnType<typeof useGameSocket> } = {};
function Probe() {
  const socket = useGameSocket({
    gameId: '23456789',
    initial: {
      game: { id: '23456789', status: 'active' } as never,
      yourColor: 'white',
      receivedAt: 0,
    },
    onAuthFailed,
  });
  useEffect(() => {
    probe.socket = socket;
  });
  return (
    <>
      <div data-testid="status">{socket.status}</div>
      <div data-testid="error">
        {socket.error ? `${socket.error.code}: ${socket.error.message}` : ''}
      </div>
      <div data-testid="opponent">{String(socket.opponentConnected)}</div>
    </>
  );
}

beforeEach(() => {
  FakeWebSocket.all = [];
  onAuthFailed.mockClear();
  vi.stubGlobal('WebSocket', FakeWebSocket);
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  resetUpgradeRequired();
});

const text = (id: string) => screen.getByTestId(id).textContent;
const settle = () => act(async () => {});

describe('an expired session (4409)', () => {
  it('renews the session, then reconnects', async () => {
    vi.useFakeTimers();
    const renew = vi.spyOn(apiClient, 'renewSession').mockResolvedValue(undefined as never);
    render(<Probe />);
    act(() => latest().drop(4409));
    expect(text('status')).toBe('reconnecting');
    await settle();
    expect(renew).toHaveBeenCalledTimes(1);
    await act(async () => vi.advanceTimersByTimeAsync(30_000));
    expect(FakeWebSocket.all).toHaveLength(2);
  });

  it('the renewal refused (logged out elsewhere) → onAuthFailed', async () => {
    vi.spyOn(apiClient, 'renewSession').mockRejectedValue(
      new ApiError(401, 'INVALID_TOKEN', 'Log in'),
    );
    render(<Probe />);
    act(() => latest().drop(4409));
    await settle();
    expect(onAuthFailed).toHaveBeenCalledTimes(1);
  });

  it('the server unreachable during renewal → keeps trying', async () => {
    vi.useFakeTimers();
    vi.spyOn(apiClient, 'renewSession').mockRejectedValue(
      new ApiError(0, 'NETWORK_ERROR', 'offline'),
    );
    render(<Probe />);
    act(() => latest().drop(4409));
    await settle();
    expect(onAuthFailed).not.toHaveBeenCalled();
    await act(async () => vi.advanceTimersByTimeAsync(30_000));
    expect(FakeWebSocket.all.length).toBeGreaterThan(1);
  });
});

describe('signed in on another device (one device per account, backend #163)', () => {
  it('4409 "Signed in on another device" → onAuthFailed(\'signed-in-elsewhere\'), no renewal, no retry', async () => {
    vi.useFakeTimers();
    const renew = vi.spyOn(apiClient, 'renewSession');
    render(<Probe />);
    act(() => latest().drop(4409, 'Signed in on another device'));
    await settle();

    expect(onAuthFailed).toHaveBeenCalledWith('signed-in-elsewhere');
    expect(renew).not.toHaveBeenCalled();
    await act(async () => vi.advanceTimersByTimeAsync(60_000));
    expect(FakeWebSocket.all).toHaveLength(1);
  });

  it('a renewal refused with SIGNED_IN_ELSEWHERE says so too', async () => {
    vi.spyOn(apiClient, 'renewSession').mockRejectedValue(
      new ApiError(401, 'SIGNED_IN_ELSEWHERE', 'Signed in on another device'),
    );
    render(<Probe />);
    act(() => latest().drop(4409, 'Signed out'));
    await settle();

    expect(onAuthFailed).toHaveBeenCalledWith('signed-in-elsewhere');
  });

  it('other 4409 reasons (signed out, expired) still renew first', async () => {
    const renew = vi.spyOn(apiClient, 'renewSession').mockResolvedValue(undefined as never);
    render(<Probe />);
    act(() => latest().drop(4409, 'Session expired'));
    await settle();

    expect(renew).toHaveBeenCalledTimes(1);
    expect(onAuthFailed).not.toHaveBeenCalled();
  });
});

describe('closing for good', () => {
  it('4426 without a version still asks for "a newer version"', () => {
    render(<Probe />);
    act(() => latest().drop(4426));
    expect(text('status')).toBe('outdated');
    expect(getUpgradeRequired()).toMatchObject({ minVersion: 'a newer version' });
  });

  it.each([
    [4000, 'ended'],
    [4404, 'not-found'],
    [4403, 'forbidden'],
  ])('%i → %s, and no reconnecting', (code, status) => {
    vi.useFakeTimers();
    render(<Probe />);
    act(() => latest().drop(code));
    expect(text('status')).toBe(status);
    act(() => vi.advanceTimersByTime(60_000));
    expect(FakeWebSocket.all).toHaveLength(1);
  });
});

describe('messages and actions', () => {
  it('opponent presence and server errors are shown', () => {
    render(<Probe />);
    act(() => latest().emit('open'));
    act(() => latest().receive({ type: 'opponent_presence', connected: true }));
    expect(text('opponent')).toBe('true');
    act(() =>
      latest().receive({ type: 'error', code: 'NOT_YOUR_TURN', message: "It's not your turn" }),
    );
    expect(text('error')).toBe("NOT_YOUR_TURN: It's not your turn");
  });

  it('every action sends its message (a move with or without promotion)', () => {
    render(<Probe />);
    act(() => latest().emit('open'));
    act(() => {
      probe.socket!.move('e2', 'e4');
      probe.socket!.move('a7', 'a8', 'q');
      probe.socket!.resign();
      probe.socket!.offerDraw();
      probe.socket!.acceptDraw();
      probe.socket!.declineDraw();
      probe.socket!.offerRematch();
      probe.socket!.acceptRematch();
      probe.socket!.declineRematch();
      probe.socket!.takeback();
    });
    expect(latest().sent).toEqual([
      { type: 'move', from: 'e2', to: 'e4' },
      { type: 'move', from: 'a7', to: 'a8', promotion: 'q' },
      { type: 'resign' },
      { type: 'offer_draw' },
      { type: 'accept_draw' },
      { type: 'decline_draw' },
      { type: 'offer_rematch' },
      { type: 'accept_rematch' },
      { type: 'decline_rematch' },
      { type: 'takeback' },
    ]);
  });

  it('an action while the connection is down says it is reconnecting', () => {
    render(<Probe />);
    act(() => latest().drop(1006));
    act(() => probe.socket!.resign());
    expect(text('error')).toBe('NOT_CONNECTED: Not connected to the server. Reconnecting…');
  });
});
