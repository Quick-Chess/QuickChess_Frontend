import { act, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  ALICE_USER,
  errorBody,
  fakeBackend,
  renderApp,
  type SentRequest,
} from '../../test/helpers.tsx';
import { loadInsightsPage } from './index.ts';
import type { InsightsSummary, InsightsTrends } from './model.ts';
import { sampleSummary, sampleTrends } from './testData.ts';

// Recharts measures its box; jsdom has no layout.
class FakeResizeObserver {
  observe() {}
  unobserve() {}
  disconnect() {}
}

interface Backend {
  summary?: InsightsSummary | { status: number; body: unknown };
  trends?: (range: string) => InsightsTrends;
}

function backend({ summary = sampleSummary(), trends }: Backend = {}): SentRequest[] {
  return fakeBackend((request) => {
    if (request.path === '/me') return { status: 200, body: { user: ALICE_USER } };
    if (request.path === '/insights/summary') {
      return 'status' in summary ? summary : { status: 200, body: summary };
    }
    if (request.path.startsWith('/insights/trends')) {
      const range = new URL(request.path, 'http://x').searchParams.get('range') ?? '24h';
      return {
        status: 200,
        body: trends ? trends(range) : sampleTrends({ range: range as InsightsTrends['range'] }),
      };
    }
    return undefined;
  });
}

/** The page is loaded on demand (with the charts library): the first render can take a while. */
const PAGE_LOAD = { timeout: 5000 };

const trendsCalls = (requests: SentRequest[]) =>
  requests.filter((r) => r.path.startsWith('/insights/trends')).map((r) => r.path);

// The page and Recharts load on demand: load them once here, with time to spare (slow with
// coverage on), instead of inside the first test's 5 s (#118: it timed out under coverage).
beforeAll(async () => {
  await loadInsightsPage();
}, 60_000);

beforeEach(() => {
  vi.stubGlobal('ResizeObserver', FakeResizeObserver);
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe('Insights page', () => {
  it('shows the headline numbers and every section', async () => {
    backend();
    renderApp('/insights');

    expect(await screen.findByRole('heading', { name: 'Insights' }, PAGE_LOAD)).toBeInTheDocument();
    expect(await screen.findByText('Players online', {}, PAGE_LOAD)).toBeInTheDocument();
    expect(screen.getByText('1,284')).toBeInTheDocument(); // accounts
    expect(screen.getByText('4 in a game')).toBeInTheDocument();
    for (const section of ['Players', 'Games', 'Server health', 'Apps & devices']) {
      expect(screen.getByRole('region', { name: section })).toBeInTheDocument();
    }
    expect(screen.getByText('Overall: Healthy')).toBeInTheDocument();
    expect(screen.getByText(/White won 50%, black 42%, draws 8%/)).toBeInTheDocument();
    expect(screen.getByText(/Most often: checkmate \(47%\)/)).toBeInTheDocument();
    // 24 h of activity: 24 games vs 20 the day before.
    expect(await screen.findByText(/\+20% vs previous 24 h/)).toBeInTheDocument();
  });

  it('is linked from the header and needs a login', async () => {
    fakeBackend(() => ({ status: 401, body: errorBody('MISSING_TOKEN', 'Log in') }));
    const { router } = renderApp('/insights');
    await waitFor(() => expect(router.state.location.pathname).toBe('/'));

    backend();
    renderApp('/lobby');
    expect(await screen.findAllByRole('link', { name: 'Insights' })).not.toHaveLength(0);
  });

  it('asks for the chosen range, on the viewer’s clock', async () => {
    const requests = backend();
    renderApp('/insights');
    await screen.findByText('Players online', {}, PAGE_LOAD);
    await waitFor(() => expect(trendsCalls(requests)[0]).toMatch(/range=24h&utcOffset=-?\d+/));

    fireEvent.click(screen.getByRole('button', { name: '7 days' }));

    await waitFor(() =>
      expect(trendsCalls(requests).some((p) => p.includes('range=7d'))).toBe(true),
    );
    expect(screen.getByRole('button', { name: '7 days' })).toHaveAttribute('aria-pressed', 'true');
    expect(await screen.findByText('Games, last 7 days')).toBeInTheDocument();
  });

  it('refreshes the numbers every 15 seconds', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const requests = backend();
    renderApp('/insights');
    await screen.findByText('Players online', {}, PAGE_LOAD);
    const before = requests.filter((r) => r.path === '/insights/summary').length;

    await act(async () => {
      await vi.advanceTimersByTimeAsync(15_500);
    });

    await waitFor(() =>
      expect(requests.filter((r) => r.path === '/insights/summary').length).toBeGreaterThan(before),
    );
    expect(screen.getByText(/Live · updated/)).toBeInTheDocument();
  });

  it('says when the live refresh is paused in a hidden tab', async () => {
    backend();
    renderApp('/insights');
    await screen.findByText('Players online', {}, PAGE_LOAD);
    vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('hidden');
    act(() => {
      document.dispatchEvent(new Event('visibilitychange'));
    });
    expect(screen.getByText('Paused while this tab is hidden')).toBeInTheDocument();
  });

  it('shows the error and tries again on request', async () => {
    let fail = true;
    fakeBackend((request) => {
      if (request.path === '/me') return { status: 200, body: { user: ALICE_USER } };
      if (request.path === '/insights/summary') {
        return fail
          ? { status: 500, body: errorBody('INTERNAL_ERROR', 'Boom') }
          : { status: 200, body: sampleSummary() };
      }
      if (request.path.startsWith('/insights/trends')) return { status: 200, body: sampleTrends() };
      return undefined;
    });
    renderApp('/insights');

    expect(
      await screen.findByText(/Couldn't load the insights/, {}, PAGE_LOAD),
    ).toBeInTheDocument();
    fail = false;
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
    expect(await screen.findByText('Players online', {}, PAGE_LOAD)).toBeInTheDocument();
  });

  it('shows a loading skeleton first', async () => {
    backend();
    renderApp('/insights');
    expect(await screen.findByLabelText('Loading the insights', {}, PAGE_LOAD)).toBeInTheDocument();
    expect(await screen.findByText('Players online', {}, PAGE_LOAD)).toBeInTheDocument();
  });

  it('keeps the page when only the charts over time fail', async () => {
    fakeBackend((request) => {
      if (request.path === '/me') return { status: 200, body: { user: ALICE_USER } };
      if (request.path === '/insights/summary') return { status: 200, body: sampleSummary() };
      if (request.path.startsWith('/insights/trends')) {
        return { status: 500, body: errorBody('INTERNAL_ERROR', 'Boom') };
      }
      return undefined;
    });
    renderApp('/insights');
    expect(
      await screen.findByText(/The charts over time couldn't load/, {}, PAGE_LOAD),
    ).toBeInTheDocument();
    expect(screen.getByText('Players online')).toBeInTheDocument();
  });

  it('shows every chart as a table on request', async () => {
    backend();
    renderApp('/insights');
    const card = (
      await screen.findByRole('heading', { name: 'How games end, last 30 days' })
    ).closest('section')!;
    fireEvent.click(within(card).getByRole('button', { name: 'Table' }));
    const table = within(card).getByRole('table');
    expect(within(table).getByText('Checkmate')).toBeInTheDocument();
    expect(within(table).getByText('280')).toBeInTheDocument();
  });

  it('shows the server details and a degraded check with its icon and word', async () => {
    const summary = sampleSummary();
    summary.server.traffic.responseMs.p95 = 700;
    backend({ summary });
    renderApp('/insights');
    expect(await screen.findByText('Overall: Degraded', {}, PAGE_LOAD)).toBeInTheDocument();
    expect(screen.getByText(/Version 0.1.0 · abc1234 · Node v22.11.0/)).toBeInTheDocument();
    expect(screen.getByText('700 ms')).toBeInTheDocument();
  });

  it('tells how many players a minimum Android version would ask to update', async () => {
    backend();
    renderApp('/insights');
    const select = await screen.findByLabelText('If the minimum were', {}, PAGE_LOAD);
    expect(screen.getByText(/seen in the last 7 days would be asked to update/)).toHaveTextContent(
      '4 players (40%)',
    );
    fireEvent.change(select, { target: { value: '1.0.5' } });
    expect(screen.getByText(/seen in the last 7 days would be asked to update/)).toHaveTextContent(
      '1 player (10%)',
    );
  });

  it('never shows names or emails: the answers have none to show', async () => {
    backend();
    renderApp('/insights');
    await screen.findByText('Players online', {}, PAGE_LOAD);
    expect(screen.queryByText(/@example\.com/)).not.toBeInTheDocument();
  });
});
