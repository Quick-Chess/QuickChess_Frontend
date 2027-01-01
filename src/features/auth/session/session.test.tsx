import { act, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router';
import { describe, expect, it, vi } from 'vitest';
import { ApiError } from '../../../shared/api/ApiError.ts';
import { reportSessionRejected } from '../../../shared/api/sessionEvents.ts';
import { ALICE_USER, BOB, fakeBackend, renderApp } from '../../../test/helpers.tsx';
import { useReturnTo } from './session.ts';

function ReturnToProbe() {
  return <div data-testid="target">{useReturnTo()}</div>;
}

describe('useReturnTo', () => {
  it('rejects a short game ID like /game/abc and falls back to /lobby', () => {
    render(
      <MemoryRouter initialEntries={[{ pathname: '/login', state: { from: '/game/abc' } }]}>
        <ReturnToProbe />
      </MemoryRouter>,
    );
    expect(screen.getByTestId('target')).toHaveTextContent('/lobby');
  });

  it('accepts a valid 8-character server-alphabet game ID', () => {
    render(
      <MemoryRouter initialEntries={[{ pathname: '/login', state: { from: '/game/23456789' } }]}>
        <ReturnToProbe />
      </MemoryRouter>,
    );
    expect(screen.getByTestId('target')).toHaveTextContent('/game/23456789');
  });

  it.each([
    ['/admin', '/admin'],
    ['/admin/logs?range=7d&q=abc', '/admin/logs?range=7d&q=abc'],
    ['/admin/users?page=2', '/admin/users?page=2'],
    ['/admin/../lobby', '/lobby'],
    ['/admins', '/lobby'],
  ])('the admin area (#153): %s → %s', (from, expected) => {
    render(
      <MemoryRouter initialEntries={[{ pathname: '/login', state: { from } }]}>
        <ReturnToProbe />
      </MemoryRouter>,
    );
    expect(screen.getByTestId('target')).toHaveTextContent(expected);
  });
});

describe('a rejected session reported by a query (shared/api/sessionEvents.ts)', () => {
  it('sends a logged-in player back to the login screen', async () => {
    fakeBackend(({ path }) =>
      path === '/me' ? { status: 200, body: { user: ALICE_USER } } : { status: 200, body: [] },
    );
    renderApp('/lobby');
    expect(await screen.findByRole('heading', { name: 'Lobby' })).toBeInTheDocument();

    act(() => reportSessionRejected());

    expect(await screen.findByRole('button', { name: 'Log in' })).toBeInTheDocument();
  });
});

describe('signed in on another device (one device per account, backend #163)', () => {
  const elsewhere = {
    status: 401,
    body: { error: { code: 'SIGNED_IN_ELSEWHERE', message: 'Signed in on another device' } },
  };

  it('a query refused with SIGNED_IN_ELSEWHERE → login screen saying so, cookies removed', async () => {
    let signedIn = true;
    const requests = fakeBackend(({ path }) => {
      if (path === '/me') return { status: 200, body: { user: ALICE_USER } };
      if (path === '/api/auth/sign-out') return { status: 204 };
      return signedIn ? { status: 200, body: [] } : elsewhere;
    });
    renderApp('/lobby');
    expect(await screen.findByRole('heading', { name: 'Lobby' })).toBeInTheDocument();

    signedIn = false;
    act(() =>
      reportSessionRejected(
        new ApiError(401, 'SIGNED_IN_ELSEWHERE', 'Signed in on another device'),
      ),
    );

    expect(await screen.findByText(/You signed in on another device/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Log in' })).toBeInTheDocument();
    expect(requests.some((r) => r.method === 'POST' && r.path === '/api/auth/sign-out')).toBe(true);
  });

  it('GET /me refused with SIGNED_IN_ELSEWHERE when the page opens → says so', async () => {
    fakeBackend(({ path }) => (path === '/api/auth/sign-out' ? { status: 204 } : elsewhere));
    renderApp('/lobby');

    expect(await screen.findByText(/You signed in on another device/)).toBeInTheDocument();
  });

  it('an ordinary rejection (expired) shows the plain login screen', async () => {
    fakeBackend(() => ({
      status: 401,
      body: { error: { code: 'INVALID_TOKEN', message: 'Unknown or expired token' } },
    }));
    renderApp('/lobby');

    expect(await screen.findByRole('button', { name: 'Log in' })).toBeInTheDocument();
    expect(screen.queryByText(/You signed in on another device/)).not.toBeInTheDocument();
  });
});

describe('the session as a query (#49)', () => {
  it("logging out drops the previous player's data: the next player sees only theirs", async () => {
    let who: 'alice' | 'bob' | undefined = 'alice';
    const users = {
      alice: ALICE_USER,
      bob: { username: 'bob', email: 'bob@example.com', createdAt: ALICE_USER.createdAt },
    };
    const opponent = (name: string) => ({
      gameId: name === 'alice' ? 'AbCd2345' : 'BbBb2345',
      status: 'active',
      yourColor: 'white',
      opponent: { ...BOB, name: name === 'alice' ? 'carol' : 'dave' },
      movesPlayed: 0,
      createdAt: '2026-12-01T09:50:00.000Z',
    });
    fakeBackend(({ method, path, body }) => {
      if (path === '/me')
        return who
          ? { status: 200, body: { user: users[who] } }
          : { status: 401, body: { error: { code: 'INVALID_TOKEN', message: 'Log in' } } };
      if (method === 'POST' && path === '/api/auth/sign-out') {
        who = undefined;
        return { status: 204 };
      }
      if (method === 'POST' && path === '/api/auth/sign-in/username') {
        who = (body as { username: 'alice' | 'bob' }).username;
        return { status: 200, body: { user: users[who] } };
      }
      if (path === '/me/game') {
        return who
          ? { status: 200, body: opponent(who) }
          : { status: 401, body: { error: { code: 'INVALID_TOKEN', message: 'Log in' } } };
      }
      return undefined;
    });
    let answerBob!: () => void;
    const bobAnswered = new Promise<void>((resolve) => {
      answerBob = resolve;
    });
    const fetchBefore = globalThis.fetch;
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string, init?: RequestInit) => {
        if (String(url).endsWith('/me/game') && who === 'bob') await bobAnswered;
        return fetchBefore(url, init);
      }),
    );
    const user = userEvent.setup();
    renderApp('/lobby');
    expect(await screen.findByText(/carol/)).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Log out' }));
    await user.type(await screen.findByLabelText('Username or email'), 'bob');
    await user.type(screen.getByLabelText('Password'), 'correct horse');
    await user.click(screen.getByRole('button', { name: 'Log in' }));

    // bob's list is slow to come: alice's (cached) must not stand in for it meanwhile.
    expect(await screen.findByRole('heading', { name: 'Lobby' })).toBeInTheDocument();
    expect(screen.queryByText(/carol/)).not.toBeInTheDocument();
    await act(async () => answerBob());
    expect(await screen.findByText(/dave/)).toBeInTheDocument();
    expect(screen.queryByText(/carol/)).not.toBeInTheDocument();
  });
});
