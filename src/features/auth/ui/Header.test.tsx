/**
 * The header: back button (left of QuickChess), QuickChess → lobby, Lobby and Past games links.
 */
import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it } from 'vitest';
import {
  ALICE_USER,
  errorBody,
  fakeBackend,
  renderApp,
  useFakeWebSocket,
} from '../../../test/helpers.tsx';

beforeEach(() => {
  useFakeWebSocket();
  // alice is logged in: GET /me answers with her (the browser sends her session cookie).
  fakeBackend((request) => {
    if (request.path === '/me') return { status: 200, body: { user: ALICE_USER } };
    if (request.path === '/me/game') return { status: 200, body: null };
    return undefined;
  });
});

/** Wait until the session is known (the header shows "Log out"). */
async function loggedIn() {
  await screen.findByRole('button', { name: 'Log out' });
}

describe('header', () => {
  it('logged in: QuickChess and Lobby both lead to the lobby', async () => {
    renderApp('/nowhere');
    await loggedIn();

    expect(screen.getByRole('link', { name: 'QuickChess' })).toHaveAttribute('href', '/lobby');
    expect(screen.getByRole('link', { name: 'Lobby' })).toHaveAttribute('href', '/lobby');
    expect(screen.getByRole('link', { name: 'Past games' })).toHaveAttribute('href', '/past-games');
  });

  it('Back goes to the previous page', async () => {
    const { router } = renderApp('/nowhere', ['/past-games/Abc23456']);
    await loggedIn();

    await userEvent.setup().click(screen.getByRole('button', { name: 'Back' }));

    expect(router.state.location.pathname).toBe('/past-games/Abc23456');
  });

  it('opened straight from a link (no previous page) → Back goes to the lobby', async () => {
    const { router } = renderApp('/nowhere');
    await loggedIn();

    await userEvent.setup().click(screen.getByRole('button', { name: 'Back' }));

    expect(router.state.location.pathname).toBe('/lobby');
  });

  it('no Back button in the lobby itself (it is the home page)', async () => {
    renderApp('/lobby');
    await loggedIn();

    expect(screen.queryByRole('button', { name: 'Back' })).not.toBeInTheDocument();
  });

  it('logged out: no Back button and no Lobby link; QuickChess leads to the login screen', async () => {
    fakeBackend(() => ({ status: 401, body: errorBody('MISSING_TOKEN', 'Not logged in') }));
    renderApp('/nowhere');
    await screen.findByText('Page not found');

    expect(screen.queryByRole('button', { name: 'Back' })).not.toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Lobby' })).not.toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'QuickChess' })).toHaveAttribute('href', '/');
  });
});
