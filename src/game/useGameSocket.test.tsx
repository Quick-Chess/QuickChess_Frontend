import { act, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { useGameSocket } from './useGameSocket.ts';

class FakeWebSocket {
  static last: FakeWebSocket | null = null;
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

  it('ignores a non-JSON frame with console.warn and keeps working', () => {
    vi.stubGlobal('WebSocket', FakeWebSocket);
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});

    render(<SocketProbe />);
    const ws = FakeWebSocket.last!;

    act(() => {
      ws.emitMessage('<html>502 Bad Gateway</html>');
    });
    expect(warn).toHaveBeenCalledTimes(1);
    expect(screen.getByTestId('status')).toHaveTextContent('connecting');

    act(() => {
      ws.emitMessage(JSON.stringify({ type: 'authenticated' }));
    });
    expect(screen.getByTestId('status')).toHaveTextContent('open');
    expect(ws.sent).toEqual([]); // nothing to send: the game id is in the URL (backend #86)
  });
});
