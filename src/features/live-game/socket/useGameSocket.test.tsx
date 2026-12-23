import { act, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { useGameSocket } from './useGameSocket.ts';

class FakeWebSocket {
  static OPEN = 1;
  static last: FakeWebSocket | null = null;
  readyState = FakeWebSocket.OPEN;
  private listeners = new Map<
    string,
    ((event: { data?: unknown; code?: number; reason?: string }) => void)[]
  >();
  sent: string[] = [];

  constructor(_url: string) {
    FakeWebSocket.last = this;
  }

  addEventListener(
    type: string,
    cb: (event: { data?: unknown; code?: number; reason?: string }) => void,
  ) {
    const list = this.listeners.get(type) ?? [];
    list.push(cb);
    this.listeners.set(type, list);
  }

  send(data: string) {
    this.sent.push(data);
  }

  close() {}

  emitMessage(data: unknown) {
    for (const cb of this.listeners.get('message') ?? []) {
      cb({ data });
    }
  }

  emitClose(code: number, reason = '') {
    this.readyState = 3; // CLOSED
    for (const cb of this.listeners.get('close') ?? []) {
      cb({ code, reason });
    }
  }
}

/** Shows the status and the last refused action; a button tries a move. */
function ActionProbe() {
  const socket = useGameSocket({
    gameId: '23456789',
    initial: {
      game: { id: '23456789', status: 'active' } as never,
      yourColor: 'white',
      receivedAt: 0,
    },
    onAuthFailed: () => {},
  });
  return (
    <>
      <div data-testid="status">{socket.status}</div>
      <div data-testid="error">{socket.error?.message}</div>
      <button type="button" onClick={() => socket.move('e2', 'e4')}>
        move
      </button>
    </>
  );
}

function SocketProbe() {
  const { status } = useGameSocket({
    gameId: '23456789',
    initial: {
      game: { id: '23456789', status: 'active' } as never,
      yourColor: 'white',
      receivedAt: 0,
    },
    onAuthFailed: () => {},
  });
  return <div data-testid="status">{status}</div>;
}

describe('useGameSocket', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
    FakeWebSocket.last = null;
  });

  it('ignores a non-JSON or malformed frame with console.warn and keeps working', () => {
    vi.stubGlobal('WebSocket', FakeWebSocket);
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});

    render(<SocketProbe />);
    const ws = FakeWebSocket.last!;

    act(() => {
      ws.emitMessage('<html>502 Bad Gateway</html>');
    });
    expect(warn).toHaveBeenCalledTimes(1);
    expect(screen.getByTestId('status')).toHaveTextContent('connecting');

    // A known type with the wrong shape is checked (serverMessageSchema) and ignored too.
    act(() => {
      ws.emitMessage(JSON.stringify({ type: 'authenticated' }));
    });
    expect(warn).toHaveBeenCalledTimes(2);
    expect(screen.getByTestId('status')).toHaveTextContent('connecting');

    act(() => {
      ws.emitMessage(JSON.stringify({ type: 'authenticated', player: { name: 'alice' } }));
    });
    expect(screen.getByTestId('status')).toHaveTextContent('open');
    expect(ws.sent).toEqual([]); // nothing to send: the game id is in the URL (backend #86)
  });

  it('an action after a final close (4429) says the connection has ended, not "Reconnecting…"', () => {
    vi.stubGlobal('WebSocket', FakeWebSocket);
    render(<ActionProbe />);
    const ws = FakeWebSocket.last!;

    act(() => ws.emitClose(4429, 'Too many messages'));
    act(() => screen.getByRole('button', { name: 'move' }).click());

    expect(screen.getByTestId('status')).toHaveTextContent('limited');
    expect(screen.getByTestId('error')).toHaveTextContent(
      'The connection to this game has ended. Reload the page.',
    );
    expect(ws.sent).toEqual([]);
  });

  it('4426 (app too old, #76): stops for good and reports the minimum version', async () => {
    const { getUpgradeRequired, resetUpgradeRequired } =
      await import('../../../shared/lib/upgradeRequired.ts');
    resetUpgradeRequired();
    vi.stubGlobal('WebSocket', FakeWebSocket);
    render(<ActionProbe />);
    const ws = FakeWebSocket.last!;

    act(() => ws.emitClose(4426, '1.0.9'));

    expect(screen.getByTestId('status')).toHaveTextContent('outdated');
    expect(getUpgradeRequired()).toEqual({ minVersion: '1.0.9', downloadUrl: undefined });
    resetUpgradeRequired();
  });
});
