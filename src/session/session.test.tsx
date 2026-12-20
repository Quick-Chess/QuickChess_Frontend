import { act, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { describe, expect, it } from 'vitest';
import { reportSessionRejected } from '../shared/api/sessionEvents.ts';
import { ALICE_USER, fakeBackend, renderApp } from '../test/helpers.tsx';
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
