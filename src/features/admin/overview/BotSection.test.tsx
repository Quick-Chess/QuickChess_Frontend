/**
 * The Overview's bot numbers (#175; GET /admin/live → bots): the engine (state with an icon and a
 * word, never colour alone), the pool, the queue, restarts, the bot games now, and the last 24
 * hours by level and character.
 */
import { screen, within } from '@testing-library/react';
import { beforeAll, beforeEach, describe, expect, it } from 'vitest';
import type { BotLive } from '../../../entities/admin/index.ts';
import { fakeBackend, renderApp, useFakeWebSocket } from '../../../test/helpers.tsx';
import { loadAdminArea } from '../index.ts';
import { adminBackend, BOTS_LIVE, LIVE } from '../testData.ts';

beforeAll(async () => {
  await loadAdminArea();
}, 60_000);

beforeEach(() => {
  useFakeWebSocket();
});

/** The admin's Overview, with `bots` as /admin/live answers it. */
async function openWith(bots: BotLive, catalog: 'loads' | 'fails' = 'loads') {
  fakeBackend(
    adminBackend((request) => {
      if (request.path === '/admin/live') return { status: 200, body: { ...LIVE, bots } };
      if (request.path === '/bots' && catalog === 'fails') return { status: 500, body: {} };
      return undefined;
    }),
  );
  renderApp('/admin');
  return screen.findByRole('region', { name: 'Games against the computer' });
}

/** A card's value and detail, by its label. */
function card(region: HTMLElement, label: string): HTMLElement {
  return within(region).getByText(label, { exact: true }).parentElement!;
}

describe('the Overview: games against the computer (#175)', () => {
  it('a ready engine: its version, the pool, the queue, restarts and the bot games now', async () => {
    const bots = await openWith(BOTS_LIVE);

    const engine = card(bots, 'Engine');
    expect(engine).toHaveTextContent('Ready');
    expect(within(engine).getByText('●')).toHaveAttribute('aria-hidden');
    expect(engine).toHaveTextContent('Stockfish 17');
    expect(card(bots, 'Engine processes busy')).toHaveTextContent('2 of 33 of 4 started');
    expect(card(bots, 'Moves waiting')).toHaveTextContent('1');
    expect(card(bots, 'Engine restarts')).toHaveTextContent(
      '0 in the last minute2 in the last 24 hours',
    );
    expect(card(bots, 'Bot games now')).toHaveTextContent('6of 50 allowed (12%)');
    expect(card(bots, 'Moves being searched')).toHaveTextContent('2');
  });

  it('the last 24 hours: started and aborted; by level (1…8, then Custom Elo) and by character (names from the catalogue, most first)', async () => {
    await openWith(BOTS_LIVE);
    const day = await screen.findByRole('region', {
      name: 'Games against the computer, last 24 hours',
    });

    expect(card(day, 'Started')).toHaveTextContent('40');
    expect(card(day, 'Aborted')).toHaveTextContent('410% of those started; the logs say why');

    const byLevel = within(day).getByRole('group', { name: 'Started by level' });
    expect(
      within(byLevel)
        .getAllByRole('listitem')
        .map((li) => li.textContent),
    ).toEqual(['Level 110(25%)', 'Level 322(55%)', 'Level 85(13%)', 'Custom Elo3(7.5%)']);
    const byCharacter = within(day).getByRole('group', { name: 'Started by character' });
    expect(await within(byCharacter).findByText('Vera', { exact: true })).toBeInTheDocument();
    expect(
      within(byCharacter)
        .getAllByRole('listitem')
        .map((li) => li.textContent),
    ).toEqual(['Vera25(63%)', 'Pip12(30%)', 'No character3(7.5%)']);
  });

  it("the catalogue can't load: the character ids are shown instead of names", async () => {
    await openWith(BOTS_LIVE, 'fails');
    const byCharacter = await screen.findByRole('group', { name: 'Started by character' });
    expect(within(byCharacter).getByText('vera', { exact: true })).toBeInTheDocument();
    expect(within(byCharacter).getByText('No character', { exact: true })).toBeInTheDocument();
  });

  it('an unavailable engine: "Unavailable" with its icon and the reason; not started yet', async () => {
    const bots = await openWith({
      ...BOTS_LIVE,
      engine: {
        ...BOTS_LIVE.engine,
        state: 'unavailable',
        reason: 'Stockfish binary not found',
        version: null,
        started: 0,
        busy: 0,
      },
    });

    const engine = card(bots, 'Engine');
    expect(engine).toHaveTextContent('Unavailable');
    expect(within(engine).getByText('■')).toHaveAttribute('aria-hidden');
    expect(engine).toHaveTextContent('stockfish, not started yet');
    expect(engine).toHaveTextContent('Stockfish binary not found');
    expect(card(bots, 'Engine processes busy')).toHaveTextContent('0 of 00 of 4 started');
  });

  it('a degraded engine: "Degraded" with its icon and the reason', async () => {
    const bots = await openWith({
      ...BOTS_LIVE,
      engine: { ...BOTS_LIVE.engine, state: 'degraded', reason: '1 of 4 processes failed' },
    });
    const engine = card(bots, 'Engine');
    expect(engine).toHaveTextContent('Degraded');
    expect(within(engine).getByText('▲')).toBeInTheDocument();
    expect(engine).toHaveTextContent('1 of 4 processes failed');
  });

  it('bot games turned off: "Off", and says so', async () => {
    const bots = await openWith({ ...BOTS_LIVE, enabled: false });
    const engine = card(bots, 'Engine');
    expect(engine).toHaveTextContent('Off');
    expect(within(engine).getByText('○')).toBeInTheDocument();
    expect(engine).toHaveTextContent('Bot games are turned off.');
  });

  it('no bot games in the last 24 hours: says so for level and character', async () => {
    await openWith({
      ...BOTS_LIVE,
      last24h: { started: 0, startedByLevel: {}, startedByCharacter: {}, aborted: 0 },
    });
    const day = await screen.findByRole('region', {
      name: 'Games against the computer, last 24 hours',
    });
    expect(card(day, 'Aborted')).toHaveTextContent('—');
    expect(
      within(day).getAllByText('No games against the computer in the last 24 hours.'),
    ).toHaveLength(2);
  });
});
