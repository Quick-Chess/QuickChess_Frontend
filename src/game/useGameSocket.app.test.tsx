/**
 * useGameSocket in the Android app (GitHub issue #72): a WebSocket ticket before every connect,
 * one retry with a new ticket on 4401, then onAuthFailed.
 */
import { act, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError } from '../shared/api/ApiError.ts';
import { FakeWebSocket, lastSocket, useFakeWebSocket } from '../test/helpers.tsx';
import { useGameSocket } from './useGameSocket.ts';

const api = vi.hoisted(() => ({
  usesTokens: true,
  socketParams: vi.fn<(gameId: string) => Promise<Record<string, string>>>(),
  renewSession: vi.fn<() => Promise<void>>(),
}));

vi.mock('../shared/api/index.ts', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../shared/api/index.ts')>()),
  apiClient: api,
}));

function Probe({ onAuthFailed = () => {} }: { onAuthFailed?: () => void }) {
  const { status } = useGameSocket({
    gameId: '23456789',
    initial: {
      game: { id: '23456789', status: 'active' } as never,
      yourColor: 'white',
      receivedAt: 0,
    },
    onAuthFailed,
  });
  return <div data-testid="status">{status}</div>;
}

let tickets = 0;

beforeEach(() => {
  useFakeWebSocket();
  tickets = 0;
  api.socketParams.mockImplementation(async () => ({
    ticket: `t${++tickets}`,
    client: 'android/1.4.2',
  }));
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.clearAllMocks();
});

describe('useGameSocket in the app', () => {
  it('connects with a fresh ticket and the client version in the URL', async () => {
    render(<Probe />);
    await waitFor(() => expect(FakeWebSocket.instances).toHaveLength(1));

    expect(api.socketParams).toHaveBeenCalledWith('23456789');
    expect(lastSocket().url).toMatch(/\/ws\/games\/23456789\?ticket=t1&client=android%2F1\.4\.2$/);
  });

  it('every reconnect gets a new ticket', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    render(<Probe />);
    await waitFor(() => expect(FakeWebSocket.instances).toHaveLength(1));

    act(() => lastSocket().drop(1006));
    await act(() => vi.advanceTimersByTimeAsync(1_000));
    await waitFor(() => expect(FakeWebSocket.instances).toHaveLength(2));
    expect(lastSocket().url).toContain('ticket=t2');
    vi.useRealTimers();
  });

  it('4401 → one more try with a new ticket; a second 4401 → onAuthFailed', async () => {
    const onAuthFailed = vi.fn();
    render(<Probe onAuthFailed={onAuthFailed} />);
    await waitFor(() => expect(FakeWebSocket.instances).toHaveLength(1));

    act(() => lastSocket().drop(4401));
    await waitFor(() => expect(FakeWebSocket.instances).toHaveLength(2));
    expect(lastSocket().url).toContain('ticket=t2');
    expect(onAuthFailed).not.toHaveBeenCalled();

    act(() => lastSocket().drop(4401));
    expect(onAuthFailed).toHaveBeenCalledTimes(1);
    expect(FakeWebSocket.instances).toHaveLength(2);
  });

  it('the ticket request refused (401) → onAuthFailed, no socket', async () => {
    api.socketParams.mockRejectedValue(new ApiError(401, 'INVALID_TOKEN', 'Log in again'));
    const onAuthFailed = vi.fn();
    render(<Probe onAuthFailed={onAuthFailed} />);

    await waitFor(() => expect(onAuthFailed).toHaveBeenCalled());
    expect(FakeWebSocket.instances).toHaveLength(0);
  });

  it('no network for the ticket → "reconnecting", and it tries again later', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    api.socketParams.mockRejectedValueOnce(new ApiError(0, 'NETWORK_ERROR', 'Offline'));
    render(<Probe />);

    await waitFor(() => expect(screen.getByTestId('status').textContent).toBe('reconnecting'));
    await act(() => vi.advanceTimersByTimeAsync(1_000));
    await waitFor(() => expect(FakeWebSocket.instances).toHaveLength(1));
    vi.useRealTimers();
  });
});
