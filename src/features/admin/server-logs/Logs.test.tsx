/**
 * /admin/logs (#153): the numbers and their change, the filters in the address, the tables, and
 * the entries (details, "Show this …", "Load older").
 */
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeAll, beforeEach, describe, expect, it } from 'vitest';
import {
  errorBody,
  fakeBackend,
  renderApp,
  useFakeWebSocket,
  type SentRequest,
} from '../../../test/helpers.tsx';
import { adminBackend, logEntry, logSummary } from '../testData.ts';
import { loadAdminArea } from '../index.ts';
import { logFiltersToParams, parseLogFilters } from './logFilters.ts';

// The admin area loads on demand: load it once here, so the first test doesn't wait for it.
beforeAll(async () => {
  await loadAdminArea();
}, 60_000);

beforeEach(() => {
  useFakeWebSocket();
});

/** The query of the last request to `path`. */
function lastQuery(requests: SentRequest[], path: string): URLSearchParams {
  const request = requests.filter((r) => r.path.split('?')[0] === path).at(-1);
  if (!request) throw new Error(`No request to ${path}`);
  return new URLSearchParams(request.path.split('?')[1]);
}

describe('the filters in the address', () => {
  it('reads what the backend accepts and drops the rest', () => {
    expect(
      parseLogFilters(new URLSearchParams('range=7d&level=error&service=http&q= abc ')),
    ).toEqual({ range: '7d', level: 'error', service: 'http', search: 'abc' });
    expect(parseLogFilters(new URLSearchParams('range=1y&level=debug&q='))).toEqual({
      range: '24h',
    });
    expect(parseLogFilters(new URLSearchParams(`q=${'x'.repeat(300)}`)).search).toHaveLength(200);
  });

  it('writes only what differs from the defaults', () => {
    expect(logFiltersToParams({ range: '24h' }).toString()).toBe('');
    expect(logFiltersToParams({ range: '1h', level: 'warn', search: 'a b' }).toString()).toBe(
      'range=1h&level=warn&q=a+b',
    );
  });

  it("opened with filters → asks for them, with the browser's UTC offset", async () => {
    const requests = fakeBackend(adminBackend());
    renderApp('/admin/logs?range=7d&level=error&service=games&q=move');
    await screen.findByRole('heading', { name: 'Logs' });

    await waitFor(() => expect(() => lastQuery(requests, '/admin/logs')).not.toThrow());
    for (const path of ['/admin/logs/summary', '/admin/logs']) {
      const query = lastQuery(requests, path);
      expect(query.get('range')).toBe('7d');
      expect(query.get('level')).toBe('error');
      expect(query.get('service')).toBe('games');
      expect(query.get('search')).toBe('move');
      expect(query.has('utcOffset')).toBe(true);
    }
    expect(screen.getByRole('button', { name: '7 days' })).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByRole('combobox', { name: 'Level' })).toHaveValue('error');
    expect(screen.getByRole('combobox', { name: 'Service' })).toHaveValue('games');
    expect(screen.getByRole('searchbox', { name: 'Search the logs' })).toHaveValue('move');
  });

  it('range, level, service and search change the address and what is asked', async () => {
    const requests = fakeBackend(adminBackend());
    const { router } = renderApp('/admin/logs');
    const user = userEvent.setup();
    await screen.findByRole('region', { name: 'Services' });

    await user.click(screen.getByRole('button', { name: '1 h' }));
    await user.selectOptions(screen.getByRole('combobox', { name: 'Level' }), 'Warnings');
    await user.selectOptions(screen.getByRole('combobox', { name: 'Service' }), 'http');
    await user.type(screen.getByRole('searchbox', { name: 'Search the logs' }), 'alice{Enter}');

    expect(router.state.location.search).toBe('?range=1h&level=warn&service=http&q=alice');
    await waitFor(() =>
      expect(lastQuery(requests, '/admin/logs/summary').get('search')).toBe('alice'),
    );
    const query = lastQuery(requests, '/admin/logs');
    expect(query.get('range')).toBe('1h');
    expect(query.get('level')).toBe('warn');
    expect(query.get('service')).toBe('http');

    await user.click(screen.getByRole('button', { name: 'Clear' }));
    expect(router.state.location.search).toBe('?range=1h&level=warn&service=http');
    expect(screen.getByRole('searchbox', { name: 'Search the logs' })).toHaveValue('');
  });
});

describe('the numbers', () => {
  it('the totals against the previous period; errors going up is bad news', async () => {
    fakeBackend(adminBackend());
    renderApp('/admin/logs');

    const entries = (await screen.findByText('Entries', { selector: 'div' })).parentElement!;
    expect(entries).toHaveTextContent('1,200');
    expect(entries).toHaveTextContent('+20% vs previous 24 h');
    const errors = screen.getByText('Errors', { selector: 'div' }).parentElement!;
    expect(errors).toHaveTextContent('New activity vs previous 24 h');
    expect(within(errors).getByText(/New activity/)).toHaveClass('text-red-400');
    expect(screen.getByText('Response time (p95)').parentElement).toHaveTextContent('42 ms');
    expect(screen.getByText('Players').parentElement).toHaveTextContent('31');
  });

  it('the charts have a table view', async () => {
    fakeBackend(adminBackend());
    renderApp('/admin/logs');
    const user = userEvent.setup();

    const chart = (await screen.findByRole('heading', { name: 'Log entries over time' })).closest(
      'section',
    )!;
    expect(within(chart).getByText('1,200 entries, 3 errors.')).toBeInTheDocument();
    await user.click(within(chart).getByRole('button', { name: 'Table' }));
    const table = within(chart).getByRole('table');
    expect(within(table).getAllByRole('row')).toHaveLength(25); // header + 24 hours
    expect(within(table).getAllByRole('row').at(-1)).toHaveTextContent('1002');
  });

  it('errors and warnings, endpoints and services', async () => {
    fakeBackend(adminBackend());
    renderApp('/admin/logs');

    const problems = await screen.findByRole('region', { name: 'Errors and warnings' });
    expect(problems).toHaveTextContent('Error');
    expect(problems).toHaveTextContent('move failed');
    expect(problems).toHaveTextContent('INTERNAL_ERROR');
    // The database's "2026-12-31 23:10:00.123+00" is read as a time.
    expect(within(problems).getAllByRole('row')[1]).not.toHaveTextContent('Invalid');

    const endpoints = screen.getByRole('region', { name: 'Endpoints' });
    expect(endpoints).toHaveTextContent('POST /games/:id');
    expect(endpoints).toHaveTextContent('6 (5%)');
    expect(endpoints).toHaveTextContent('55 ms');

    const services = screen.getByRole('region', { name: 'Services' });
    expect(within(services).getAllByRole('row')).toHaveLength(3);
  });

  it("a problem's Show searches for it; a service filters the page", async () => {
    fakeBackend(adminBackend());
    const { router } = renderApp('/admin/logs');
    const user = userEvent.setup();

    await user.click(await screen.findByRole('button', { name: 'Show the entries: move failed' }));
    expect(router.state.location.search).toBe('?level=error&service=games&q=move+failed');

    await user.click(screen.getByRole('button', { name: 'http' }));
    expect(new URLSearchParams(router.state.location.search).get('service')).toBe('http');
    await user.click(screen.getByRole('button', { name: 'http' }));
    expect(new URLSearchParams(router.state.location.search).has('service')).toBe(false);
  });

  it('nothing in the range: says so in each table', async () => {
    fakeBackend(
      adminBackend((r) =>
        r.path.startsWith('/admin/logs/summary')
          ? {
              status: 200,
              body: logSummary({
                totals: { entries: 0, warnings: 0, errors: 0, requests: 0, p95: null, players: 0 },
                services: [],
                problems: [],
                endpoints: [],
              }),
            }
          : undefined,
      ),
    );
    renderApp('/admin/logs');

    expect(await screen.findByText('No errors or warnings in this range.')).toBeInTheDocument();
    expect(screen.getAllByText('No requests in this range.')).toHaveLength(2);
    expect(screen.getByText('No entries in this range.')).toBeInTheDocument();
    expect(screen.getByText('No entries match these filters.')).toBeInTheDocument();
  });

  it("couldn't load → says so", async () => {
    fakeBackend(
      adminBackend((r) =>
        r.path.startsWith('/admin/logs/summary')
          ? { status: 500, body: errorBody('INTERNAL_ERROR', 'The database is down') }
          : undefined,
      ),
    );
    renderApp('/admin/logs');

    expect(
      await screen.findByText(/Couldn't load the numbers: The database is down/),
    ).toBeInTheDocument();
  });
});

describe('the entries', () => {
  it('newest first; an entry opens to its details and "Show this request / player"', async () => {
    fakeBackend(
      adminBackend((r) =>
        r.path.startsWith('/admin/logs?')
          ? {
              status: 200,
              body: {
                entries: [
                  logEntry(2, {
                    level: 'error',
                    message: 'move failed',
                    context: { gameId: 'AbCd2345' },
                  }),
                  logEntry(1),
                ],
                hasMore: false,
              },
            }
          : undefined,
      ),
    );
    const { router } = renderApp('/admin/logs');
    const user = userEvent.setup();

    const list = await screen.findByRole('region', { name: 'Log entries' });
    const items = await within(list).findAllByRole('listitem');
    expect(items[0]).toHaveTextContent('Error');
    expect(items[0]).toHaveTextContent('move failed');
    expect(items[1]).toHaveTextContent('POST /games → 201');

    await user.click(within(items[1]!).getByText('request completed'));
    expect(within(items[1]!).getByText(/"durationMs": 12/)).toBeVisible();
    await user.click(within(items[1]!).getByRole('button', { name: 'Show this request' }));
    expect(new URLSearchParams(router.state.location.search).get('q')).toBe('req-1');

    // The list is asked for again with the search: find the entries again.
    const [first] = await within(
      await screen.findByRole('region', { name: 'Log entries' }),
    ).findAllByRole('listitem');
    await user.click(within(first!).getByText('move failed'));
    expect(within(first!).queryByRole('button', { name: 'Show this player' })).toBeNull();
    await user.click(within(first!).getByRole('button', { name: 'Show this game' }));
    expect(new URLSearchParams(router.state.location.search).get('q')).toBe('AbCd2345');
  });

  it('"Load older" asks for the entries before the last one shown', async () => {
    const requests = fakeBackend(
      adminBackend((r) => {
        if (!r.path.startsWith('/admin/logs?')) return undefined;
        const before = new URLSearchParams(r.path.split('?')[1]).get('before');
        return {
          status: 200,
          body: before
            ? { entries: [logEntry(3)], hasMore: false }
            : { entries: [logEntry(1), logEntry(2)], hasMore: true },
        };
      }),
    );
    renderApp('/admin/logs');
    const user = userEvent.setup();

    await user.click(await screen.findByRole('button', { name: 'Load older' }));

    const list = screen.getByRole('region', { name: 'Log entries' });
    await waitFor(() => expect(within(list).getAllByRole('listitem')).toHaveLength(3));
    expect(lastQuery(requests, '/admin/logs').get('before')).toBe('2');
    expect(lastQuery(requests, '/admin/logs').get('limit')).toBe('50');
    expect(screen.queryByRole('button', { name: 'Load older' })).not.toBeInTheDocument();
  });
});
