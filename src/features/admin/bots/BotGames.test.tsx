/**
 * /admin/bots (#175; GET /admin/bots): the range in the address, the totals, the table by
 * opponent, games per day with its table view, and the empty state.
 */
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { fakeBackend, renderApp, useFakeWebSocket } from '../../../test/helpers.tsx';
import { loadAdminArea } from '../index.ts';
import { adminBackend, botStats, NO_BOT_GAMES } from '../testData.ts';

beforeAll(async () => {
  await loadAdminArea();
}, 60_000);

beforeEach(() => {
  useFakeWebSocket();
});

const botCalls = (requests: { path: string }[]) =>
  requests.filter((r) => r.path.startsWith('/admin/bots')).map((r) => r.path);

function card(label: string): HTMLElement {
  const totals = screen.getByRole('region', { name: 'Totals' });
  return within(totals).getByText(label, { exact: true }).parentElement!;
}

describe('Bot games (#175)', () => {
  it("the tab opens it; 7 days by default, with the viewer's UTC offset", async () => {
    const requests = fakeBackend(adminBackend());
    renderApp('/admin');
    const tabs = await screen.findByRole('navigation', { name: 'Admin' });
    await userEvent.setup().click(within(tabs).getByRole('link', { name: 'Bot games' }));

    expect(await screen.findByRole('heading', { name: 'Bot games', level: 1 })).toBeInTheDocument();
    expect(within(tabs).getByRole('link', { name: 'Bot games' })).toHaveAttribute(
      'aria-current',
      'page',
    );
    expect(screen.getByRole('button', { name: '7 days' })).toHaveAttribute('aria-pressed', 'true');
    await waitFor(() =>
      expect(botCalls(requests)[0]).toMatch(/^\/admin\/bots\?range=7d&utcOffset=-?\d+$/),
    );
  });

  it('the totals: rates as percentages, averages per game', async () => {
    fakeBackend(adminBackend());
    renderApp('/admin/bots');
    await screen.findByRole('region', { name: 'Totals' });

    expect(card('Games')).toHaveTextContent('40');
    expect(card('Completion rate')).toHaveTextContent('90%Ended with a result');
    expect(card('Abort rate')).toHaveTextContent('10%4 aborted');
    expect(card('Player wins')).toHaveTextContent('12');
    expect(card('Bot wins')).toHaveTextContent('22');
    expect(card('Draws')).toHaveTextContent('2');
    expect(card('Hints per game')).toHaveTextContent('1.145 in all');
    expect(card('Takebacks per game')).toHaveTextContent('0.415 in all');
    expect(card('Assisted')).toHaveTextContent('53%21 games used a hint or a takeback');
  });

  it('by opponent: character and level, most played first, with the same columns', async () => {
    fakeBackend(adminBackend());
    renderApp('/admin/bots');
    const table = await screen.findByRole('table', { name: /by opponent/ });

    expect(
      within(table)
        .getAllByRole('columnheader')
        .map((th) => th.textContent),
    ).toEqual([
      'Opponent',
      'Games',
      'Completed',
      'Aborted',
      'Player wins',
      'Bot wins',
      'Draws',
      'Hints per game',
      'Takebacks per game',
      'Assisted',
    ]);
    // The names come from the bot catalogue once it loads.
    await within(table).findByRole('rowheader', { name: 'Vera · Level 3' });
    const rows = within(table)
      .getAllByRole('row')
      .slice(1)
      .map((row) => [...row.querySelectorAll('th, td')].map((c) => c.textContent));
    expect(rows).toEqual([
      ['Vera · Level 3', '30', '90%', '10% (3)', '10', '15', '2', '1.5', '0.4', '60%'],
      ['No character · Custom Elo', '10', '90%', '10% (1)', '2', '7', '0', '0.0', '0.3', '30%'],
    ]);
  });

  it('games per day: a chart, and a table view with every day of the range', async () => {
    fakeBackend(adminBackend());
    renderApp('/admin/bots');

    const chart = await screen.findByRole('region', { name: 'Games per day' });
    expect(
      within(chart).getByRole('img', { name: 'Bot games started per day' }),
    ).toBeInTheDocument();
    expect(chart).toHaveTextContent(/40 games in 7 days; the busiest day, .+, had 40\./);

    await userEvent.setup().click(within(chart).getByRole('button', { name: /table/i }));
    const rows = within(within(chart).getByRole('table')).getAllByRole('row').slice(1);
    // 7 days back to today: 8 days, the ones without games as 0.
    expect(rows.length).toBeGreaterThanOrEqual(8);
    expect(rows.map((row) => row.lastElementChild?.textContent).filter((v) => v !== '0')).toEqual([
      '40',
    ]);
  });

  it('30 days: the range goes in the address and is asked for; Back returns to 7 days', async () => {
    const requests = fakeBackend(
      adminBackend((r) =>
        r.path.startsWith('/admin/bots?range=30d')
          ? { status: 200, body: botStats({ range: '30d' }) }
          : undefined,
      ),
    );
    const { router } = renderApp('/admin/bots');
    await screen.findByRole('region', { name: 'Totals' });

    await userEvent.setup().click(screen.getByRole('button', { name: '30 days' }));
    await waitFor(() => expect(router.state.location.search).toBe('?range=30d'));
    expect(screen.getByRole('button', { name: '30 days' })).toHaveAttribute('aria-pressed', 'true');
    await waitFor(() => expect(botCalls(requests).some((p) => p.includes('range=30d'))).toBe(true));
    expect(await screen.findByText(/40 games in 30 days/)).toBeInTheDocument();

    await router.navigate(-1);
    await waitFor(() =>
      expect(screen.getByRole('button', { name: '7 days' })).toHaveAttribute(
        'aria-pressed',
        'true',
      ),
    );
  });

  it('opened with ?range=30d asks for 30 days; an unknown range reads as 7 days', async () => {
    const requests = fakeBackend(adminBackend());
    const { unmount } = renderApp('/admin/bots?range=30d');
    await waitFor(() => expect(botCalls(requests)[0]).toMatch(/range=30d/));
    expect(await screen.findByRole('button', { name: '30 days' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    unmount();

    const again = fakeBackend(adminBackend());
    renderApp('/admin/bots?range=1y');
    await waitFor(() => expect(botCalls(again)[0]).toMatch(/range=7d/));
  });

  it('no games in the range: "No games against the computer in this range."', async () => {
    fakeBackend(
      adminBackend((r) =>
        r.path.startsWith('/admin/bots')
          ? { status: 200, body: botStats(NO_BOT_GAMES) }
          : undefined,
      ),
    );
    renderApp('/admin/bots');

    expect(
      await screen.findByText('No games against the computer in this range.'),
    ).toBeInTheDocument();
    expect(screen.queryByRole('region', { name: 'Totals' })).not.toBeInTheDocument();
    expect(screen.queryByRole('table')).not.toBeInTheDocument();
  });

  it("couldn't load: says so; Try again asks again", async () => {
    let fail = true;
    fakeBackend(
      adminBackend((r) =>
        fail && r.path.startsWith('/admin/bots')
          ? { status: 500, body: { error: { code: 'INTERNAL_ERROR', message: 'broke' } } }
          : undefined,
      ),
    );
    renderApp('/admin/bots');

    expect(await screen.findByText(/Couldn't load the bot games/)).toBeInTheDocument();
    fail = false;
    await userEvent.setup().click(screen.getByRole('button', { name: 'Try again' }));
    expect(await screen.findByRole('region', { name: 'Totals' })).toBeInTheDocument();
  });
});
