/**
 * The character picker (#127): the bot setup with a catalogue that has characters, on the fake
 * backend. The plain level cards (an older server) are in BotSetup.test.tsx.
 */
import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { BotCatalog, BotCharacter } from '../../../entities/game/index.ts';
import {
  ALICE_USER,
  fakeBackend,
  renderApp,
  sampleGame,
  useFakeWebSocket,
  type SentRequest,
} from '../../../test/helpers.tsx';
import { BOT_SETTINGS_KEY } from '../model/settings.ts';

const character = (
  id: string,
  name: string,
  level: number | null,
  approxElo: number | null,
  style: string,
): BotCharacter => ({
  id,
  name,
  level,
  approxElo,
  style,
  tagline: `${name}'s tagline.`,
  bio: `${name}'s bio.`,
  avatarKey: id,
});

const CATALOG: BotCatalog = {
  enabled: true,
  engine: { name: 'Stockfish 17' },
  levels: [
    { level: 1, name: 'Beginner', approxElo: 800, description: 'a' },
    { level: 5, name: 'Club', approxElo: 1650, description: 'b' },
    { level: 8, name: 'Maximum', approxElo: null, description: 'c' },
  ],
  characters: [
    character('pip', 'Pip', 1, 800, 'aggressive'),
    character('vera', 'Vera', 5, 1650, 'aggressive'),
    character('zenith', 'Zenith', 8, null, 'balanced'),
    character('custom', 'Custom', null, null, 'balanced'),
  ],
  custom: { eloMin: 1300, eloMax: 3200, thinkMsMin: 100, thinkMsMax: 3000, thinkMsDefault: 1000 },
  timeControls: [{ initialMs: 600_000, incrementMs: 0 }],
  hintsPerGame: 3,
};
const STARTED = {
  ...sampleGame({
    bot: { color: 'black', name: 'Vera · Level 5', level: 5, elo: 1650, characterId: 'vera' },
  }),
  yourColor: 'white',
};
const TEN_MINUTES = { initialMs: 600_000, incrementMs: 0 };

function backend(catalog: unknown = CATALOG) {
  return fakeBackend((request) => {
    if (request.path === '/me') return { status: 200, body: { user: ALICE_USER } };
    if (request.path === '/me/game') return { status: 200, body: null };
    if (request.path === '/bots') return { status: 200, body: catalog };
    if (request.method === 'POST' && request.path === '/games/bot') {
      return { status: 201, body: STARTED };
    }
    return undefined;
  });
}
const starts = (requests: SentRequest[]) =>
  requests.filter((r) => r.method === 'POST' && r.path === '/games/bot').map((r) => r.body);

beforeEach(() => {
  useFakeWebSocket();
  localStorage.clear();
  vi.spyOn(console, 'error').mockImplementation(() => {});
});
afterEach(() => vi.restoreAllMocks());

// Start opens the game page (a lazy route): slow under a full parallel run, so 5 s for it.
describe('the character picker', () => {
  it('one card per character: face, name, level and ≈Elo, style, tagline; no level cards', async () => {
    backend();
    renderApp('/play/computer');

    const group = await screen.findByRole('group', { name: 'Opponent' });
    expect(within(group).getAllByRole('radio')).toHaveLength(4);
    expect(screen.queryByRole('group', { name: 'Level' })).not.toBeInTheDocument();

    const vera = within(group).getByRole('radio', { name: 'Vera, Level 5, about 1650 Elo' });
    expect(vera).toHaveAccessibleDescription("Vera's tagline.");
    const card = vera.closest('label')!;
    expect(card.querySelector('[data-avatar="vera"]')).toBeInTheDocument();
    expect(card).toHaveTextContent(/^Vera Level 5 · ≈1650\s*Aggressive\s*Vera's tagline\.$/);
    expect(within(group).getByRole('radio', { name: /^Zenith, Level 8, full strength/ }));
  });

  it('the first character is chosen at first; a click chooses another → its character id', async () => {
    const requests = backend();
    const user = userEvent.setup();
    renderApp('/play/computer');

    expect(await screen.findByRole('radio', { name: /^Pip/ })).toBeChecked();
    await user.click(screen.getByText('Vera'));
    expect(screen.getByRole('radio', { name: /^Vera/ })).toBeChecked();
    await user.click(screen.getByRole('button', { name: 'Start game' }));

    expect(
      await screen.findByRole('heading', { name: /Game AbCd2345/ }, { timeout: 5_000 }),
    ).toBeInTheDocument();
    expect(starts(requests)).toEqual([
      { characterId: 'vera', color: 'random', timeControl: TEN_MINUTES, visibility: 'private' },
    ]);
    // Remembered as its level: the next visit starts on Vera.
    expect(JSON.parse(localStorage.getItem(BOT_SETTINGS_KEY)!)).toMatchObject({
      strength: { kind: 'level', level: 5 },
    });
  });

  it('arrow keys move between characters (a radio group)', async () => {
    backend();
    const user = userEvent.setup();
    renderApp('/play/computer');

    const pip = await screen.findByRole('radio', { name: /^Pip/ });
    pip.focus();
    await user.keyboard('{ArrowDown}');
    expect(screen.getByRole('radio', { name: /^Vera/ })).toBeChecked();
    await user.keyboard('{ArrowDown}');
    expect(screen.getByRole('radio', { name: /^Zenith/ })).toBeChecked();
  });

  it('the remembered choice is chosen again', async () => {
    localStorage.setItem(
      BOT_SETTINGS_KEY,
      JSON.stringify({ strength: { kind: 'level', level: 8 }, color: 'black' }),
    );
    backend();
    renderApp('/play/computer');

    expect(await screen.findByRole('radio', { name: /^Zenith/ })).toBeChecked();
    expect(screen.getByRole('radio', { name: 'Black' })).toBeChecked();
  });

  it('About: a sheet with the large face, style, tagline and bio; Close returns', async () => {
    backend();
    const user = userEvent.setup();
    renderApp('/play/computer');

    await user.click(await screen.findByRole('button', { name: 'About Vera' }));
    const sheet = screen.getByRole('dialog', { name: 'Vera' });
    expect(sheet).toHaveTextContent("Vera's bio.");
    expect(sheet).toHaveTextContent('Aggressive');
    expect(sheet.querySelector('svg[data-avatar="vera"]')).toHaveAttribute('width', '160');
    await user.click(within(sheet).getByRole('button', { name: 'Close' }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    // Reading about Vera doesn't choose her.
    expect(screen.getByRole('radio', { name: /^Pip/ })).toBeChecked();
  });

  it('Custom opens Advanced with an exact strength; a character turns it off again', async () => {
    const requests = backend();
    const user = userEvent.setup();
    renderApp('/play/computer');

    await user.click(await screen.findByText('Custom'));
    expect(screen.getByRole('radio', { name: /^Custom/ })).toBeChecked();
    expect(screen.getByRole('checkbox', { name: /exact strength/ })).toBeChecked();
    expect(screen.getByRole('slider', { name: 'Elo' })).toBeEnabled();

    await user.click(screen.getByText('Vera'));
    expect(screen.getByRole('checkbox', { name: /exact strength/ })).not.toBeChecked();

    await user.click(screen.getByText('Custom'));
    await user.click(screen.getByRole('button', { name: 'Start game' }));
    await screen.findByRole('heading', { name: /Game AbCd2345/ }, { timeout: 5_000 });
    expect(starts(requests)).toEqual([
      {
        elo: 2250,
        thinkMs: 1000,
        color: 'random',
        timeControl: TEN_MINUTES,
        visibility: 'private',
      },
    ]);
  });

  it('no custom strength on the server → no Custom card', async () => {
    backend({ ...CATALOG, custom: null });
    renderApp('/play/computer');

    const group = await screen.findByRole('group', { name: 'Opponent' });
    expect(within(group).getAllByRole('radio')).toHaveLength(3);
    expect(within(group).queryByRole('radio', { name: /^Custom/ })).not.toBeInTheDocument();
  });

  it('an unknown avatar key or style still shows: the neutral face, the style word', async () => {
    backend({
      ...CATALOG,
      characters: [{ ...character('nova', 'Nova', 1, 800, 'sneaky'), avatarKey: 'nova-2' }],
    });
    renderApp('/play/computer');

    const nova = await screen.findByRole('radio', { name: /^Nova/ });
    const card = nova.closest('label')!;
    expect(card.querySelector('[data-avatar="fallback"]')).toBeInTheDocument();
    expect(card).toHaveTextContent('Sneaky');
  });

  it('the cards come in with motion only when motion is allowed', async () => {
    backend();
    renderApp('/play/computer');

    const card = (await screen.findByRole('radio', { name: /^Pip/ })).closest(
      'label',
    )!.parentElement!;
    expect(card.className).toContain('motion-safe:animate-[character-in');
    expect(card.className).not.toMatch(/(^|\s)animate-/);
  });
});
