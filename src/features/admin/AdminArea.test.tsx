/**
 * The admin area (#153): who gets in (an admin, a player, nobody), the header's Admin link, the
 * tabs, and the Overview (GET /admin/live).
 */
import { act, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  ALICE_USER,
  errorBody,
  fakeBackend,
  renderApp,
  useFakeWebSocket,
} from '../../test/helpers.tsx';
import { adminBackend, LIVE, NOT_AN_ADMIN } from './testData.ts';
import { loadAdminArea } from './index.ts';

// The admin area loads on demand: load it once here, so the first test doesn't wait for it.
beforeAll(async () => {
  await loadAdminArea();
}, 60_000);

beforeEach(() => {
  useFakeWebSocket();
});

/** A signed-in player who isn't an admin. */
function playerBackend() {
  return fakeBackend((request) => {
    if (request.path === '/me') return { status: 200, body: { user: ALICE_USER } };
    if (request.path === '/me/game') return { status: 200, body: null };
    if (request.path.startsWith('/admin')) return NOT_AN_ADMIN;
    return undefined;
  });
}

describe('who gets in', () => {
  it('an admin: the tabs and the Overview; the header has an Admin link', async () => {
    fakeBackend(adminBackend());
    renderApp('/admin');

    expect(await screen.findByRole('heading', { name: 'Overview' })).toBeInTheDocument();
    const tabs = screen.getByRole('navigation', { name: 'Admin' });
    expect(within(tabs).getByRole('link', { name: 'Overview' })).toHaveAttribute(
      'aria-current',
      'page',
    );
    expect(within(tabs).getByRole('link', { name: 'Logs' })).toHaveAttribute('href', '/admin/logs');
    expect(within(tabs).getByRole('link', { name: 'Users' })).toHaveAttribute(
      'href',
      '/admin/users',
    );
    expect(screen.getByRole('banner')).toContainElement(
      screen.getByRole('link', { name: 'Admin' }),
    );
  });

  it('a player: "This account isn\'t an admin", no admin data, no Admin link, still signed in', async () => {
    const requests = playerBackend();
    renderApp('/admin');

    expect(await screen.findByText("This account isn't an admin.")).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Back to the lobby' })).toHaveAttribute(
      'href',
      '/lobby',
    );
    expect(screen.queryByRole('link', { name: 'Admin' })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Log out' })).toBeInTheDocument();
    expect(requests.map((r) => r.path)).not.toContain('/admin/live');
  });

  it('a player sees no Admin link anywhere (the session is asked once)', async () => {
    const requests = playerBackend();
    renderApp('/lobby');

    await screen.findByRole('button', { name: 'Log out' });
    await waitFor(() =>
      expect(requests.filter((r) => r.path === '/admin/session')).toHaveLength(1),
    );
    expect(screen.queryByRole('link', { name: 'Admin' })).not.toBeInTheDocument();
  });

  it('logged out: the login screen, and nothing asked of the admin API', async () => {
    const requests = fakeBackend(() => ({
      status: 401,
      body: errorBody('MISSING_TOKEN', 'Not logged in'),
    }));
    renderApp('/admin/logs?range=7d');

    expect(await screen.findByRole('heading', { name: 'Log in' })).toBeInTheDocument();
    expect(requests.some((r) => r.path.startsWith('/admin'))).toBe(false);
  });

  it('the session ended (401 ADMIN_LOGIN_REQUIRED) → the login screen', async () => {
    fakeBackend(
      adminBackend((r) =>
        r.path === '/admin/session'
          ? { status: 401, body: errorBody('ADMIN_LOGIN_REQUIRED', 'Not logged in as an admin') }
          : undefined,
      ),
    );
    renderApp('/admin');

    expect(await screen.findByRole('heading', { name: 'Log in' })).toBeInTheDocument();
  });

  it('the role is taken away while the page is open → "This account isn\'t an admin"', async () => {
    let admin = true;
    fakeBackend(
      adminBackend((r) => (!admin && r.path.startsWith('/admin') ? NOT_AN_ADMIN : undefined)),
    );
    renderApp('/admin');
    await screen.findByRole('heading', { name: 'Overview' });

    admin = false;
    await userEvent.setup().click(screen.getByRole('button', { name: 'Refresh' }));

    expect(await screen.findByText("This account isn't an admin.")).toBeInTheDocument();
  });

  it('the server is down → says so, with Try again', async () => {
    let down = true;
    fakeBackend(
      adminBackend((r) =>
        down && r.path === '/admin/session'
          ? { status: 500, body: errorBody('INTERNAL_ERROR', 'Something broke') }
          : undefined,
      ),
    );
    renderApp('/admin');

    expect(await screen.findByText(/Couldn't open the admin area/)).toBeInTheDocument();
    down = false;
    await userEvent.setup().click(screen.getByRole('button', { name: 'Try again' }));
    expect(await screen.findByRole('heading', { name: 'Overview' })).toBeInTheDocument();
  });

  it('an unknown admin page → "Page not found" under the tabs', async () => {
    fakeBackend(adminBackend());
    renderApp('/admin/nothing');

    expect(await screen.findByRole('heading', { name: 'Page not found' })).toBeInTheDocument();
    expect(screen.getByRole('navigation', { name: 'Admin' })).toBeInTheDocument();
  });
});

describe('the Overview', () => {
  it('shows the live numbers', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true, now: Date.parse('2026-12-31T12:30:00.000Z') });
    fakeBackend(adminBackend());
    renderApp('/admin');

    const games = await screen.findByRole('region', { name: 'Games' });
    expect(within(games).getByText('Live games').parentElement).toHaveTextContent(
      'Live games15of 500 allowed (3%)',
    );
    expect(within(games).getByText('Being played').nextSibling).toHaveTextContent('12');
    expect(within(games).getByText('Waiting for an opponent').nextSibling).toHaveTextContent('3');
    expect(within(games).getByText('Public games').nextSibling).toHaveTextContent('4');

    const people = screen.getByRole('region', { name: 'People' });
    expect(within(people).getByText('Players with a game open').parentElement).toHaveTextContent(
      'Players with a game open27Connected to a game now, on 30 connections',
    );
    expect(within(people).getByText('Spectators').nextSibling).toHaveTextContent('5');

    const since = screen.getByRole('region', { name: 'Since the server started' });
    expect(within(since).getByText('Server up for').nextSibling).toHaveTextContent('1 d 2 h');
    expect(within(since).getByText('Games started').nextSibling).toHaveTextContent('240');
    expect(within(since).getByText('Games finished').nextSibling).toHaveTextContent('225');
  });

  it('refreshes every 10 s, and stops when "Refresh every 10 s" is off', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const requests = fakeBackend(adminBackend());
    renderApp('/admin');
    await screen.findByRole('region', { name: 'Games' });
    const asked = () => requests.filter((r) => r.path === '/admin/live').length;
    expect(asked()).toBe(1);

    await act(() => vi.advanceTimersByTimeAsync(10_000));
    await waitFor(() => expect(asked()).toBe(2));

    await userEvent
      .setup({ advanceTimers: vi.advanceTimersByTime })
      .click(screen.getByRole('switch', { name: 'Refresh every 10 s' }));
    await act(() => vi.advanceTimersByTimeAsync(30_000));
    expect(asked()).toBe(2);
    expect(screen.getByRole('status')).toHaveTextContent('Not refreshing');
  });

  it("couldn't load → says so; Try again asks again", async () => {
    let fail = true;
    fakeBackend(
      adminBackend((r) =>
        fail && r.path === '/admin/live'
          ? { status: 500, body: errorBody('INTERNAL_ERROR', 'The numbers broke') }
          : undefined,
      ),
    );
    renderApp('/admin');

    expect(await screen.findByText(/Couldn't load the numbers/)).toBeInTheDocument();
    fail = false;
    await userEvent.setup().click(screen.getByRole('button', { name: 'Try again' }));
    expect(await screen.findByRole('region', { name: 'Games' })).toBeInTheDocument();
    expect(LIVE.games.active).toBe(12);
  });
});
