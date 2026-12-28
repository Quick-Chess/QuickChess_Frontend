/**
 * Test helpers: a fake backend (fetch), a fake WebSocket, sample data, and rendering the whole
 * app at a given address. No real server is involved.
 */
import { act, render, screen, waitFor } from '@testing-library/react';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { expect, vi } from 'vitest';
import App from '../App.tsx';
import { AppProviders } from '../app/providers.tsx';
import { createQueryClient } from '../shared/api/queryClient.ts';
import type { ClientMessage, GameView, ServerMessage } from '../entities/game/index.ts';
import type { User } from '../entities/player/index.ts';
import { SessionProvider } from '../features/auth/index.ts';

// ── Fake backend ─────────────────────────────────────────────────────────────

export interface FakeResponse {
  status: number;
  body?: unknown;
  /** Extra response headers, e.g. { 'Retry-After': '30' }. */
  headers?: Record<string, string>;
}

/**
 * A request the app made: method, path (without /api) and JSON body. `withCookies`: sent with
 * `credentials: 'include'`, so a real browser would send the session cookies with it.
 */
export interface SentRequest {
  method: string;
  path: string;
  body: unknown;
  withCookies: boolean;
  /** The Android app's headers (GitHub issue #72); undefined on the website. */
  authorization?: string;
  client?: string;
}

type Handler = (request: SentRequest) => FakeResponse | undefined;

/**
 * Replace fetch. `handler` answers each request (undefined → 404). Returns the list of requests
 * made, for checking what was sent.
 */
export function fakeBackend(handler: Handler): SentRequest[] {
  const requests: SentRequest[] = [];
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string, init: RequestInit = {}) => {
      const request: SentRequest = {
        method: init.method ?? 'GET',
        path: url.replace(/^\/api/, ''),
        body: init.body ? JSON.parse(String(init.body)) : undefined,
        withCookies: init.credentials === 'include',
        authorization: (init.headers as Record<string, string> | undefined)?.authorization,
        client: (init.headers as Record<string, string> | undefined)?.['x-quickchess-client'],
      };
      requests.push(request);
      const { status, body, headers } = handler(request) ?? {
        status: 404,
        body: { error: { code: 'NOT_FOUND', message: 'Not found' } },
      };
      return new Response(body === undefined ? null : JSON.stringify(body), {
        status,
        headers: { 'content-type': 'application/json', ...headers },
      });
    }),
  );
  return requests;
}

export function errorBody(code: string, message: string, details?: unknown) {
  return { error: { code, message, ...(details !== undefined && { details }) } };
}

/** better-auth's error body (its routes, /api/auth/*): the same fields, without the wrapper. */
export function authErrorBody(code: string, message: string, details?: unknown) {
  return errorBody(code, message, details).error;
}

// ── Fake WebSocket ───────────────────────────────────────────────────────────

/** Stands in for the browser's WebSocket. The test plays the server's part. */
export class FakeWebSocket extends EventTarget {
  static readonly CONNECTING = 0;
  static readonly OPEN = 1;
  static readonly CLOSED = 3;
  static instances: FakeWebSocket[] = [];

  readyState = FakeWebSocket.CONNECTING;
  /** Messages the app sent, parsed. */
  sent: ClientMessage[] = [];

  readonly url: string;

  constructor(url: string) {
    super();
    this.url = url;
    FakeWebSocket.instances.push(this);
  }

  send(data: string) {
    this.sent.push(JSON.parse(data) as ClientMessage);
  }

  /** The app closing it (e.g. leaving the page). */
  close() {
    if (this.readyState === FakeWebSocket.CLOSED) return;
    this.readyState = FakeWebSocket.CLOSED;
    this.dispatchEvent(new CloseEvent('close', { code: 1000 }));
  }

  // ── the server's side ──

  open() {
    this.readyState = FakeWebSocket.OPEN;
    this.dispatchEvent(new Event('open'));
  }

  receive(message: ServerMessage) {
    this.dispatchEvent(new MessageEvent('message', { data: JSON.stringify(message) }));
  }

  /** The server or the network closing it. */
  drop(code = 1006, reason = '') {
    this.readyState = FakeWebSocket.CLOSED;
    this.dispatchEvent(new CloseEvent('close', { code, reason }));
  }

  /** The types of the messages the app sent, e.g. ['move', 'offer_draw']. */
  sentTypes(): string[] {
    return this.sent.map((m) => m.type);
  }
}

export function useFakeWebSocket() {
  FakeWebSocket.instances = [];
  vi.stubGlobal('WebSocket', FakeWebSocket);
}

export function lastSocket(): FakeWebSocket {
  const socket = FakeWebSocket.instances.at(-1);
  if (!socket) throw new Error('No WebSocket was opened');
  return socket;
}

/**
 * A game page opened by the app (e.g. after starting a game): the fake server accepts its
 * connection, since the board shows only after 'authenticated' (GitHub issue #141). Resolves to
 * the page's heading.
 */
export async function findGamePage(gameId: string) {
  await waitFor(() => expect(lastSocket().url).toContain(gameId), { timeout: 5_000 });
  const socket = lastSocket();
  if (socket.readyState !== FakeWebSocket.OPEN) {
    act(() => socket.open());
    act(() => socket.receive({ type: 'authenticated', player: ALICE }));
  }
  return screen.findByRole('heading', { name: new RegExp(`Game ${gameId}`) });
}

// ── Sample data ──────────────────────────────────────────────────────────────

export const ALICE = { name: 'alice' };
export const BOB = { name: 'bob' };

export const ALICE_USER: User = {
  username: 'alice',
  email: 'alice@example.com',
  createdAt: '2026-01-01T00:00:00.000Z',
};

export const START_FEN = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';

/** An active game, alice (White) vs bob (Black), no moves yet; override any field. */
export function sampleGame(overrides: Partial<GameView> = {}): GameView {
  return {
    gameId: 'AbCd2345',
    bot: null,
    takebacks: 0,
    matchmaking: false,
    searchMsLeft: null,
    assisted: false,
    hintsUsed: 0,
    hintsLeft: null,
    status: 'active',
    white: ALICE,
    black: BOB,
    timeControl: { initialMs: 600_000, incrementMs: 0 },
    fen: START_FEN,
    turn: 'white',
    moves: [],
    clock: { whiteMs: 600_000, blackMs: 600_000, running: null },
    firstMoveMsLeft: 60_000,
    disconnectMsLeft: { white: null, black: null },
    drawOffer: null,
    result: null,
    createdAt: '2026-01-01T00:00:00.000Z',
    startedAt: '2026-01-01T00:00:00.000Z',
    endedAt: null,
    visibility: 'private',
    spectators: 0,
    ...overrides,
  };
}

// ── Rendering ────────────────────────────────────────────────────────────────

/**
 * The whole app (providers, routes, session) at `path`, as ClientRoot.tsx renders it (a data router, in memory).
 * `router` can go back (router.navigate(-1)) like the browser's Back button.
 */
export function renderApp(
  /** A path, or a location with router state (e.g. the Spectate list's watchGameState). */
  path: string | { pathname: string; state: unknown },
  history: string[] = [],
  /** `appRetries`: keep the app's retry rule (shared/api/queryClient.ts) instead of none. */
  { appRetries = false }: { appRetries?: boolean } = {},
) {
  const router = createMemoryRouter(
    [
      {
        path: '*',
        element: (
          <SessionProvider>
            <App />
          </SessionProvider>
        ),
      },
    ],
    { initialEntries: [...history, path] },
  );
  // A fresh query cache per test, without retries (tests answer once) unless asked for.
  const queryClient = createQueryClient();
  if (!appRetries) queryClient.setDefaultOptions({ queries: { retry: false } });
  return {
    ...render(
      <AppProviders queryClient={queryClient}>
        <RouterProvider router={router} />
      </AppProviders>,
    ),
    router,
    queryClient,
  };
}
