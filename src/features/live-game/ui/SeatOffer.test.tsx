/**
 * The choices someone who isn't a player gets (Quick-Chess/QuickChess_Backend#222): the socket's
 * offer (SeatOffer) and the waiting game's preview (JoinOrWatch). Each kind of offer shows only
 * the buttons it allows; nothing is sent until one is pressed.
 */
import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { describe, expect, it, vi } from 'vitest';
import type { GamePreview } from '../../../entities/game/index.ts';
import type { SocketOffer } from '../socket/useGameSocket.ts';
import { JoinOrWatch } from './JoinOrWatch.tsx';
import { SeatOffer } from './SeatOffer.tsx';

function renderOffer(offer: SocketOffer, notice?: string) {
  const onJoin = vi.fn();
  const onWatch = vi.fn();
  render(
    <MemoryRouter>
      <SeatOffer gameId="ABCD2345" offer={offer} notice={notice} onJoin={onJoin} onWatch={onWatch}>
        <p>alice plays White</p>
      </SeatOffer>
    </MemoryRouter>,
  );
  return { onJoin, onWatch };
}

const button = (name: string) => screen.queryByRole('button', { name });

describe('SeatOffer: what the socket offers', () => {
  it('a public waiting game: Join as player (first choice) and Watch', () => {
    const { onJoin, onWatch } = renderOffer({ kind: 'join', canWatch: true });

    expect(screen.getByText('Join this game?')).toBeInTheDocument();
    expect(screen.getByText('Its seat is free: join to play.')).toBeInTheDocument();
    expect(screen.getByText('alice plays White')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Back to lobby' })).toHaveAttribute('href', '/lobby');

    fireEvent.click(button('Join as player')!);
    expect(onJoin).toHaveBeenCalledTimes(1);
    fireEvent.click(button('Watch')!);
    expect(onWatch).toHaveBeenCalledTimes(1);
  });

  it('a private waiting game: Join as player only; no Watch', () => {
    const { onJoin, onWatch } = renderOffer({ kind: 'join', canWatch: false });

    expect(screen.getByText('Join this game?')).toBeInTheDocument();
    expect(button('Watch')).toBeNull();
    fireEvent.click(button('Join as player')!);
    expect(onJoin).toHaveBeenCalledTimes(1);
    expect(onWatch).not.toHaveBeenCalled();
  });

  it('both seats taken (a public game): Watch only, with the notice that the seat just went', () => {
    const { onJoin, onWatch } = renderOffer(
      { kind: 'watch' },
      'Someone just took the seat. You can still watch.',
    );

    expect(screen.getByText('Watch this game?')).toBeInTheDocument();
    expect(
      screen.getByText('Both seats are taken. You can watch it as a spectator.'),
    ).toBeInTheDocument();
    expect(
      screen.getByText('Someone just took the seat. You can still watch.'),
    ).toBeInTheDocument();
    expect(button('Join as player')).toBeNull();
    fireEvent.click(button('Watch')!);
    expect(onWatch).toHaveBeenCalledTimes(1);
    expect(onJoin).not.toHaveBeenCalled();
  });

  it('a notice is announced; without one, nothing is', () => {
    renderOffer({ kind: 'join', canWatch: true }, 'Someone just took the seat.');
    const notice = screen.getByText('Someone just took the seat.');
    expect(notice.closest('[role="alert"], [role="status"]')).not.toBeNull();
  });

  it('no notice: no warning shown', () => {
    renderOffer({ kind: 'join', canWatch: true });
    expect(screen.queryByRole('alert')).toBeNull();
    expect(screen.queryByRole('status')).toBeNull();
  });
});

function preview(overrides: Partial<GamePreview> = {}): GamePreview {
  return {
    role: 'visitor',
    gameId: 'ABCD2345',
    status: 'waiting',
    visibility: 'public',
    creator: { name: 'alice' },
    creatorColor: 'white',
    timeControl: { initialMs: 600_000, incrementMs: 0 },
    canJoin: true,
    canWatch: true,
    ...overrides,
  } as GamePreview;
}

function renderPreview(game: GamePreview, message?: string) {
  const onJoin = vi.fn();
  const onWatch = vi.fn();
  render(
    <MemoryRouter>
      <JoinOrWatch preview={game} message={message} onJoin={onJoin} onWatch={onWatch} />
    </MemoryRouter>,
  );
  return { onJoin, onWatch };
}

describe('JoinOrWatch: a waiting game opened from its link', () => {
  it('public, creator White: "Join or watch", you would play Black, both buttons', () => {
    const { onJoin, onWatch } = renderPreview(preview());

    expect(screen.getByText('Join or watch')).toBeInTheDocument();
    expect(screen.getByText('alice')).toBeInTheDocument();
    expect(screen.getByText('You would play').nextElementSibling).toHaveTextContent('Black');
    fireEvent.click(button('Join as player')!);
    fireEvent.click(button('Watch')!);
    expect(onJoin).toHaveBeenCalledTimes(1);
    expect(onWatch).toHaveBeenCalledTimes(1);
  });

  it('private, creator Black: "Join this game?", you would play White, no Watch', () => {
    renderPreview(preview({ visibility: 'private', creatorColor: 'black', canWatch: false }));

    expect(screen.getByText('Join this game?')).toBeInTheDocument();
    expect(screen.getByText('You would play').nextElementSibling).toHaveTextContent('White');
    expect(button('Watch')).toBeNull();
    expect(button('Join as player')).not.toBeNull();
    expect(screen.getByRole('link', { name: 'Back to lobby' })).toHaveAttribute('href', '/lobby');
  });

  it('a notice is shown above the buttons', () => {
    renderPreview(preview(), 'Someone just took the seat.');
    expect(screen.getByText('Someone just took the seat.')).toBeInTheDocument();
  });
});
