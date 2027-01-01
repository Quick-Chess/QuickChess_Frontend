/**
 * /admin/users (#153): the list (search and pages in the address), and Ban, Unban and End
 * sessions, with the backend's refusals.
 */
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeAll, beforeEach, describe, expect, it } from 'vitest';
import {
  errorBody,
  fakeBackend,
  renderApp,
  useFakeWebSocket,
  type FakeResponse,
  type SentRequest,
} from '../../../test/helpers.tsx';
import { adminBackend, adminUser } from '../testData.ts';
import { loadAdminArea } from '../index.ts';

// The admin area loads on demand: load it once here, so the first test doesn't wait for it.
beforeAll(async () => {
  await loadAdminArea();
}, 60_000);

beforeEach(() => {
  useFakeWebSocket();
});

const BOB = adminUser({ username: 'bob', email: 'bob@example.com' });
const BANNED = adminUser({
  username: 'eve',
  email: 'eve@example.com',
  banned: true,
  banReason: 'cheating',
  banExpires: '2027-01-08T10:00:00.000Z',
});
const CHIEF = adminUser({ username: 'chief', email: 'chief@example.com', role: 'admin' });

function usersPage(users = [BOB, BANNED, CHIEF], total = users.length, page = 1): FakeResponse {
  return { status: 200, body: { users, total, page, pageSize: 20 } };
}

/** The backend with these accounts; `action` answers the POSTs. */
function backend(action?: (request: SentRequest) => FakeResponse | undefined) {
  return fakeBackend(
    adminBackend((r) => {
      if (r.method === 'POST') return action?.(r);
      if (r.path.startsWith('/admin/users')) return usersPage();
      return undefined;
    }),
  );
}

const row = (username: string) =>
  screen.getByRole('rowheader', { name: new RegExp(`^${username}`) }).closest('tr')!;

describe('the list', () => {
  it("every action's accessible name contains its visible text (axe label-content-name-mismatch)", async () => {
    backend();
    renderApp('/admin/users');
    await screen.findByRole('table', { name: 'Accounts' });

    const buttons = [
      ...within(row('bob')).getAllByRole('button'),
      ...within(row('eve')).getAllByRole('button'),
    ];
    expect(buttons.map((b) => b.getAttribute('aria-label'))).toEqual([
      'Ban bob',
      'End sessions for bob',
      'Unban eve',
      'End sessions for eve',
    ]);
    for (const button of buttons) {
      expect(button.getAttribute('aria-label')).toContain(button.textContent?.trim());
    }
  });

  it('each account with its email, join date and status; admins have no actions', async () => {
    backend();
    renderApp('/admin/users');

    await screen.findByRole('table', { name: 'Accounts' });
    expect(screen.getByText('3 accounts')).toBeInTheDocument();
    expect(row('bob')).toHaveTextContent('bob@example.com');
    expect(row('bob')).toHaveTextContent('Active');
    expect(within(row('bob')).getByRole('button', { name: 'Ban bob' })).toBeInTheDocument();

    expect(row('eve')).toHaveTextContent('Banned');
    expect(row('eve')).toHaveTextContent('cheating');
    expect(row('eve')).toHaveTextContent(/until .*2027/);
    expect(within(row('eve')).getByRole('button', { name: 'Unban eve' })).toBeInTheDocument();

    expect(row('chief')).toHaveTextContent('(you)');
    expect(row('chief')).toHaveTextContent('Admin');
    expect(within(row('chief')).queryAllByRole('button')).toHaveLength(0);
    expect(row('chief')).toHaveTextContent("Admins can't be banned here");
  });

  it('search and pages are in the address and in what is asked', async () => {
    const requests = fakeBackend(
      adminBackend((r) =>
        r.path.startsWith('/admin/users') ? usersPage([BOB], 45, 1) : undefined,
      ),
    );
    const { router } = renderApp('/admin/users');
    const user = userEvent.setup();
    await screen.findByText('Page 1 of 3');

    await user.type(screen.getByRole('searchbox', { name: 'Search by username' }), 'bo{Enter}');
    expect(router.state.location.search).toBe('?q=bo');
    await user.click(await screen.findByRole('button', { name: 'Older' }));
    expect(router.state.location.search).toBe('?q=bo&page=2');

    await waitFor(() => {
      const query = new URLSearchParams(requests.at(-1)!.path.split('?')[1]);
      expect(query.get('search')).toBe('bo');
      expect(query.get('page')).toBe('2');
      expect(query.get('pageSize')).toBe('20');
    });
    expect(screen.getByText(/with "bo" in the username/)).toBeInTheDocument();
  });

  it('no match → says so', async () => {
    fakeBackend(
      adminBackend((r) => (r.path.startsWith('/admin/users') ? usersPage([], 0) : undefined)),
    );
    renderApp('/admin/users?q=zzz');

    expect(await screen.findByText('No username contains "zzz".')).toBeInTheDocument();
  });
});

describe('ban', () => {
  it('a reason and a length (7 days by default) → banned, said, and the list asked again', async () => {
    const requests = backend((r) =>
      r.path === '/admin/users/bob/ban'
        ? {
            status: 200,
            body: {
              user: {
                ...BOB,
                banned: true,
                banReason: 'spam',
                banExpires: '2027-01-08T00:00:00.000Z',
              },
            },
          }
        : undefined,
    );
    renderApp('/admin/users');
    const user = userEvent.setup();

    await user.click(await screen.findByRole('button', { name: 'Ban bob' }));
    const dialog = screen.getByRole('dialog', { name: 'Ban bob?' });
    expect(within(dialog).getByRole('radio', { name: '7 days' })).toBeChecked();

    // No reason: asked for, nothing sent.
    await user.click(within(dialog).getByRole('button', { name: 'Ban' }));
    expect(within(dialog).getByText('Give a reason: the player sees it')).toBeInTheDocument();
    expect(requests.some((r) => r.method === 'POST')).toBe(false);

    await user.type(within(dialog).getByRole('textbox', { name: /Reason/ }), '  spam  ');
    await user.click(within(dialog).getByRole('button', { name: 'Ban' }));

    expect(await screen.findByText(/bob is banned until/)).toBeInTheDocument();
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    const sent = requests.find((r) => r.method === 'POST')!;
    expect(sent.path).toBe('/admin/users/bob/ban');
    expect(sent.body).toEqual({ reason: 'spam', days: 7 });
    await waitFor(() =>
      expect(requests.filter((r) => r.path.startsWith('/admin/users?'))).toHaveLength(2),
    );
  });

  it('"Until lifted" sends no days', async () => {
    const requests = backend(() => ({
      status: 200,
      body: { user: { ...BOB, banned: true, banReason: 'abuse' } },
    }));
    renderApp('/admin/users');
    const user = userEvent.setup();

    await user.click(await screen.findByRole('button', { name: 'Ban bob' }));
    await user.type(screen.getByRole('textbox', { name: /Reason/ }), 'abuse');
    await user.click(screen.getByRole('radio', { name: 'Until lifted' }));
    await user.click(screen.getByRole('button', { name: 'Ban' }));

    expect(await screen.findByText('bob is banned until an admin lifts it.')).toBeInTheDocument();
    expect(requests.find((r) => r.method === 'POST')!.body).toEqual({ reason: 'abuse' });
  });

  it.each([
    [
      'the reason refused',
      {
        status: 400,
        body: errorBody('VALIDATION_ERROR', 'Invalid', [
          { path: 'reason', message: 'Reason must be at most 200 characters' },
        ]),
      },
      'Reason must be at most 200 characters',
    ],
    [
      'an admin',
      { status: 403, body: errorBody('TARGET_IS_ADMIN', "Admins can't be banned") },
      "Admins can't be banned",
    ],
    [
      'gone meanwhile',
      { status: 404, body: errorBody('USER_NOT_FOUND', 'No user with this username') },
      'No user with this username',
    ],
  ])('refused (%s) → said in the dialog, which stays open', async (_, answer, message) => {
    backend(() => answer as FakeResponse);
    renderApp('/admin/users');
    const user = userEvent.setup();

    await user.click(await screen.findByRole('button', { name: 'Ban bob' }));
    await user.type(screen.getByRole('textbox', { name: /Reason/ }), 'spam');
    await user.click(screen.getByRole('button', { name: 'Ban' }));

    const dialog = screen.getByRole('dialog', { name: 'Ban bob?' });
    expect(await within(dialog).findByText(message)).toBeInTheDocument();
  });
});

describe('unban and end sessions', () => {
  it('Unban → lifted, said', async () => {
    const requests = backend((r) =>
      r.path === '/admin/users/eve/unban'
        ? {
            status: 200,
            body: { user: { ...BANNED, banned: false, banReason: null, banExpires: null } },
          }
        : undefined,
    );
    renderApp('/admin/users');

    await userEvent.setup().click(await screen.findByRole('button', { name: 'Unban eve' }));

    expect(await screen.findByText('eve is no longer banned.')).toBeInTheDocument();
    expect(requests.filter((r) => r.method === 'POST').map((r) => r.path)).toEqual([
      '/admin/users/eve/unban',
    ]);
  });

  it('End sessions asks first; Cancel sends nothing, confirming signs them out', async () => {
    const requests = backend((r) =>
      r.path === '/admin/users/bob/end-sessions' ? { status: 204 } : undefined,
    );
    renderApp('/admin/users');
    const user = userEvent.setup();
    const posts = () => requests.filter((r) => r.method === 'POST');

    await user.click(await screen.findByRole('button', { name: 'End sessions for bob' }));
    await user.click(
      within(screen.getByRole('alertdialog', { name: 'Sign bob out everywhere?' })).getByRole(
        'button',
        { name: 'Cancel' },
      ),
    );
    expect(posts()).toHaveLength(0);

    await user.click(screen.getByRole('button', { name: 'End sessions for bob' }));
    await user.click(
      within(screen.getByRole('alertdialog')).getByRole('button', { name: 'Sign out everywhere' }),
    );

    expect(await screen.findByText('bob is signed out everywhere.')).toBeInTheDocument();
    expect(posts().map((r) => r.path)).toEqual(['/admin/users/bob/end-sessions']);
  });
});
