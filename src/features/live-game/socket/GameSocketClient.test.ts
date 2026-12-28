/**
 * GameSocketClient without React (#51): messages, reconnects, close codes, the
 * hidden-page rule and sending.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { getUpgradeRequired, resetUpgradeRequired } from '../../../shared/lib/upgradeRequired.ts';
import { sampleGame } from '../../../test/helpers.tsx';
import {
  GameSocketClient,
  isFinalStatus,
  type ConnectionStatus,
  type GameSocketEvents,
} from './GameSocketClient.ts';

class FakeSocket {
  static OPEN = 1;
  static all: FakeSocket[] = [];
  readyState = 0;
  sent: unknown[] = [];
  closedWith?: { code?: number; reason?: string };
  readonly url: string;
  private listeners = new Map<string, ((event: unknown) => void)[]>();
  constructor(url: string) {
    this.url = url;
    FakeSocket.all.push(this);
  }
  addEventListener(type: string, listener: (event: unknown) => void) {
    this.listeners.set(type, [...(this.listeners.get(type) ?? []), listener]);
  }
  send(data: string) {
    this.sent.push(JSON.parse(data));
  }
  /** The client closing it: the browser then reports a close. */
  close(code?: number, reason?: string) {
    this.closedWith = { code, reason };
    this.drop(code ?? 1005, reason ?? '');
  }
  open() {
    this.readyState = FakeSocket.OPEN;
  }
  receive(message: unknown) {
    this.emit('message', { data: typeof message === 'string' ? message : JSON.stringify(message) });
  }
  drop(code: number, reason = '') {
    this.readyState = 3;
    this.emit('close', { code, reason });
  }
  private emit(type: string, event: unknown) {
    for (const listener of this.listeners.get(type) ?? []) listener(event);
  }
}
const latest = () => FakeSocket.all.at(-1)!;

/** A client on the fake socket, recording every event; `active` and visibility under control. */
function setUp(options: { active?: boolean } = {}) {
  let active = options.active ?? true;
  let visibility: ((visible: boolean) => void) | undefined;
  const stopWatching = vi.fn();
  const client = new GameSocketClient({
    url: 'ws://test/ws/games/AbCd2345',
    isActive: () => active,
    watchVisibility: (listener) => {
      visibility = listener;
      return stopWatching;
    },
    WebSocketClass: FakeSocket as unknown as typeof WebSocket,
  });
  const events: { [K in keyof GameSocketEvents]: GameSocketEvents[K][] } = {
    status: [],
    state: [],
    presence: [],
    players: [],
    saved: [],
    offer: [],
    spectators: [],
    error: [],
    hint: [],
    authFailed: [],
  };
  for (const name of Object.keys(events) as (keyof GameSocketEvents)[]) {
    client.on(name, (value) => (events[name] as unknown[]).push(value));
  }
  client.start();
  return {
    client,
    events,
    stopWatching,
    setActive: (value: boolean) => {
      active = value;
    },
    setVisible: (visible: boolean) => visibility?.(visible),
  };
}

/** The server accepts the connection. */
function accept(socket = latest()) {
  socket.open();
  socket.receive({ type: 'authenticated', player: { playerId: 'p1', name: 'alice' } });
}

beforeEach(() => {
  FakeSocket.all = [];
  vi.useFakeTimers();
  vi.spyOn(console, 'warn').mockImplementation(() => {});
});
afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
  resetUpgradeRequired();
});

describe('messages', () => {
  it('connects to the game address; authenticated → open; state, presence and errors as events', () => {
    const { events } = setUp();
    expect(latest().url).toBe('ws://test/ws/games/AbCd2345');

    accept();
    const game = sampleGame();
    latest().receive({ type: 'game_state', game, yourColor: 'white' });
    latest().receive({ type: 'opponent_presence', connected: true });
    latest().receive({ type: 'error', code: 'ILLEGAL_MOVE', message: 'That move is not legal.' });

    expect(events.status).toEqual(['open']);
    expect(events.state).toEqual([{ game, yourColor: 'white' }]);
    expect(events.presence).toEqual([true]);
    expect(events.error).toEqual([{ code: 'ILLEGAL_MOVE', message: 'That move is not legal.' }]);
  });

  it('a hint (#128): stamped with the position of the last game_state; none before one', () => {
    const { events } = setUp();
    accept();
    // Before any game_state there is no position to put it on.
    latest().receive({ type: 'hint', from: 'g1', to: 'f3', hintsLeft: 2 });
    expect(events.hint).toEqual([]);

    const moved = sampleGame({
      moves: [{ color: 'white', from: 'e2', to: 'e4', san: 'e4', clockMsLeft: 1 }],
      takebacks: 1,
    });
    latest().receive({ type: 'game_state', game: moved, yourColor: 'white' });
    latest().receive({ type: 'hint', from: 'e7', to: 'e8', promotion: 'q', hintsLeft: 1 });
    expect(events.hint).toEqual([
      { from: 'e7', to: 'e8', promotion: 'q', hintsLeft: 1, token: '1:1' },
    ]);
  });

  it("an error's details reach the listeners (e.g. a hint's retryable)", () => {
    const { events } = setUp();
    accept();
    latest().receive({
      type: 'error',
      code: 'HINT_NOT_AVAILABLE',
      message: 'busy',
      details: { retryable: true },
    });
    expect(events.error).toEqual([
      { code: 'HINT_NOT_AVAILABLE', message: 'busy', details: { retryable: true } },
    ]);
  });

  it('a malformed or unknown message is ignored (and reported)', () => {
    const { events } = setUp();
    latest().receive('not json');
    latest().receive({ type: 'something_new' });
    latest().receive({ type: 'game_state', game: { id: 'x' } });

    expect(events.state).toEqual([]);
    expect(events.status).toEqual([]);
    expect(console.warn).toHaveBeenCalledTimes(3);
  });
});

describe('reconnecting', () => {
  it('after 1 s, 2 s, 4 s … up to 10 s; a successful connection starts again at 1 s', async () => {
    const { events } = setUp();
    const delays: number[] = [];
    for (let i = 0; i < 6; i += 1) {
      latest().drop(1006);
      const before = FakeSocket.all.length;
      let waited = 0;
      while (FakeSocket.all.length === before) {
        await vi.advanceTimersByTimeAsync(500);
        waited += 500;
      }
      delays.push(waited);
    }
    expect(delays).toEqual([1000, 2000, 4000, 8000, 10000, 10000]);
    expect(events.status.every((s) => s === 'reconnecting')).toBe(true);
    expect(events.presence.every((p) => p === undefined)).toBe(true);

    accept();
    latest().drop(1006);
    await vi.advanceTimersByTimeAsync(1000);
    expect(FakeSocket.all).toHaveLength(8);
  });
});

describe('close codes', () => {
  it('4401 (no session) → authFailed, no retry', async () => {
    const { events } = setUp();
    latest().drop(4401, 'Not logged in');
    await vi.advanceTimersByTimeAsync(60_000);

    expect(events.authFailed).toEqual([undefined]);
    expect(FakeSocket.all).toHaveLength(1);
  });

  it.each([
    ['Signed out', undefined],
    ['Session ended', undefined],
    ['Account suspended', undefined],
    ['Signed in on another device', 'signed-in-elsewhere'],
  ])(
    '4409 "%s" (session ended) → authFailed(%s) at once, no reconnect, ended',
    async (why, reason) => {
      const { client, events } = setUp();
      accept();
      latest().drop(4409, why);
      await vi.advanceTimersByTimeAsync(60_000);

      expect(events.authFailed).toEqual([reason]);
      expect(FakeSocket.all).toHaveLength(1);
      expect(client.send({ type: 'resign' })).toBe('ended');
    },
  );

  it.each([
    [4000, 'ended'],
    [4403, 'private'],
    [4404, 'not-found'],
    [4429, 'limited'],
    [4426, 'outdated'],
    [4430, 'full'],
    [4431, 'playing-elsewhere'],
    [4410, 'opened-elsewhere'],
  ] as const)('%i → status %s for good: no reconnect, sending says ended', async (code, status) => {
    const { client, events } = setUp();
    accept();
    latest().drop(code, '');
    await vi.advanceTimersByTimeAsync(60_000);

    expect(events.status.at(-1)).toBe(status);
    expect(isFinalStatus(client.status)).toBe(true);
    expect(events.presence.at(-1)).toBeUndefined();
    expect(events.players.at(-1)).toBeUndefined();
    expect(FakeSocket.all).toHaveLength(1);
    expect(client.send({ type: 'resign' })).toBe('ended');
  });

  it('4426 also asks for the update, with the minimum version from the reason', () => {
    setUp();
    latest().drop(4426, '1.4.0');
    expect(getUpgradeRequired()).toEqual({ minVersion: '1.4.0' });
  });
});

describe('the page hidden during an active game (#74)', () => {
  it('closes the connection on purpose (no reconnect); shown again → reconnects at once', async () => {
    const { events, setVisible } = setUp({ active: true });
    accept();

    setVisible(false);
    expect(latest().closedWith).toEqual({ code: 1000, reason: 'page hidden' });
    await vi.advanceTimersByTimeAsync(60_000);
    expect(FakeSocket.all).toHaveLength(1);
    expect(events.status.at(-1)).toBe('reconnecting');

    setVisible(true);
    expect(FakeSocket.all).toHaveLength(2);
  });

  it('not while waiting for an opponent or after the game', () => {
    const { setVisible } = setUp({ active: false });
    accept();
    setVisible(false);
    expect(latest().closedWith).toBeUndefined();
  });

  it('a game that became active later counts (isActive is asked each time)', () => {
    const { setVisible, setActive } = setUp({ active: false });
    accept();
    setActive(true);
    setVisible(false);
    expect(latest().closedWith).toEqual({ code: 1000, reason: 'page hidden' });
  });
});

describe('sending and closing', () => {
  it('sends JSON while connected; says "not connected" while reconnecting', () => {
    const { client } = setUp();
    expect(client.send({ type: 'offer_draw' })).toBe('not-connected');
    accept();
    expect(client.send({ type: 'move', from: 'e2', to: 'e4' })).toBe('sent');
    expect(client.send({ type: 'takeback' })).toBe('sent');
    expect(latest().sent).toEqual([{ type: 'move', from: 'e2', to: 'e4' }, { type: 'takeback' }]);
  });

  it('open but not yet authenticated (#141): nothing is sent, "not connected"', () => {
    const { client } = setUp();
    latest().open();
    expect(client.send({ type: 'move', from: 'e2', to: 'e4' })).toBe('not-connected');
    expect(latest().sent).toEqual([]);
    latest().receive({ type: 'authenticated', player: { playerId: 'p1', name: 'alice' } });
    expect(client.send({ type: 'resign' })).toBe('sent');
    expect(latest().sent).toEqual([{ type: 'resign' }]);
  });

  it('after a drop, the new connection sends only once it is accepted again (#141)', () => {
    const { client } = setUp();
    accept();
    latest().drop(1006);
    vi.advanceTimersByTime(1_000);
    latest().open();
    expect(client.send({ type: 'resign' })).toBe('not-connected');
    expect(latest().sent).toEqual([]);
    latest().receive({ type: 'authenticated', player: { playerId: 'p1', name: 'alice' } });
    expect(client.send({ type: 'resign' })).toBe('sent');
  });

  it('close(): the connection closes, visibility is no longer watched, nothing more happens', async () => {
    const { client, events, stopWatching } = setUp();
    accept();
    const seen: ConnectionStatus[] = [...events.status];

    client.close();
    await vi.advanceTimersByTimeAsync(60_000);

    expect(latest().closedWith).toBeDefined();
    expect(stopWatching).toHaveBeenCalledTimes(1);
    expect(events.status).toEqual(seen);
    expect(FakeSocket.all).toHaveLength(1);
  });

  it('a listener can stop listening', () => {
    const { client } = setUp();
    const listener = vi.fn();
    const stop = client.on('status', listener);
    stop();
    accept();
    expect(listener).not.toHaveBeenCalled();
  });
});

describe('the module', () => {
  it('has no React import: it works, and is tested, without React (#51)', () => {
    const [source] = Object.values(
      import.meta.glob<string>('/src/features/live-game/socket/GameSocketClient.ts', {
        query: '?raw',
        import: 'default',
        eager: true,
      }),
    );
    expect(source).toMatch(/export class GameSocketClient/);
    expect(source).not.toMatch(/from 'react'/);
  });
});

describe('presence of both players (backend #220)', () => {
  it("'presence' becomes the players event; a drop makes it unknown again", () => {
    const { events } = setUp();
    accept();

    latest().receive({ type: 'presence', white: true, black: false });
    expect(events.players).toEqual([{ white: true, black: false }]);

    latest().drop(1006);
    expect(events.players.at(-1)).toBeUndefined();
  });

  it('a takeover (4410) never reconnects by itself: the two would keep taking the game back', async () => {
    const { events } = setUp();
    accept();
    latest().drop(4410, 'Game opened on another device');
    await vi.advanceTimersByTimeAsync(5 * 60_000);

    expect(events.status.at(-1)).toBe('opened-elsewhere');
    expect(events.authFailed).toEqual([]);
    expect(FakeSocket.all).toHaveLength(1);
  });
});

describe('the save status (backend #221)', () => {
  it("'game_saved' becomes the saved event", () => {
    const { events } = setUp();
    accept();

    latest().receive({ type: 'game_saved', saved: true });
    latest().receive({ type: 'game_saved', saved: false });

    expect(events.saved).toEqual([true, false]);
  });
});

describe('offers to someone not in the game (backend #222)', () => {
  it("'seat_available' and 'seat_taken' become the offer event; join and watch are sent", () => {
    const { client, events } = setUp();
    accept();

    latest().receive({ type: 'seat_available', canWatch: true });
    latest().receive({ type: 'seat_taken' });
    client.send({ type: 'join' });
    client.send({ type: 'watch' });

    expect(events.offer).toEqual([{ kind: 'join', canWatch: true }, { kind: 'watch' }]);
    expect(latest().sent).toEqual([{ type: 'join' }, { type: 'watch' }]);
  });
});

describe('spectators (backend #201)', () => {
  it("a spectator's state: yourColor null; the count arrives as its own event", () => {
    const { events } = setUp();
    accept();
    const game = sampleGame({ visibility: 'public' });

    latest().receive({ type: 'game_state', game, role: 'spectator', yourColor: null });
    latest().receive({ type: 'spectators', count: 5 });

    expect(events.state).toEqual([{ game, yourColor: null }]);
    expect(events.spectators).toEqual([5]);
  });

  it('a role that contradicts the colour is refused (reported, not shown)', () => {
    const { events } = setUp();
    accept();

    latest().receive({
      type: 'game_state',
      game: sampleGame(),
      role: 'spectator',
      yourColor: 'white',
    });
    latest().receive({ type: 'game_state', game: sampleGame(), role: 'player', yourColor: null });

    expect(events.state).toEqual([]);
    expect(console.warn).toHaveBeenCalledTimes(2);
  });

  it('an older server sends no role or game fields: a player, private, nobody watching', () => {
    const { events } = setUp();
    accept();
    const { visibility: _v, spectators: _s, ...older } = sampleGame();

    latest().receive({ type: 'game_state', game: older, yourColor: 'black' });

    expect(events.state).toEqual([
      { game: { ...older, visibility: 'private', spectators: 0 }, yourColor: 'black' },
    ]);
  });
});
