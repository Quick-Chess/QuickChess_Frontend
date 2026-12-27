/**
 * One game's connection, and the view for your role in it (Quick-Chess/QuickChess_Backend#201):
 * the player's view (LiveGame) or the spectator's (SpectatorGame).
 *
 * The connection lives here, above both views, so a spectator who takes the empty seat keeps it:
 * the server switches the connection to a player's and its next state has their colour, and this
 * component swaps the view. There is one connection per game, opened only while the game is
 * waiting or live.
 */
import { useEffect } from 'react';
import { Spinner } from '../../../shared/ui/index.ts';
import type { SignOutReason } from '../../auth/index.ts';
import { asPlayerSocket, useGameSocket, type GameSnapshot } from '../socket/useGameSocket.ts';
import { GameRefusal } from './GameRefusal.tsx';
import { LiveGame } from './LiveGame.tsx';
import { PlayingElsewhere } from './PlayingElsewhere.tsx';
import { SpectatorGame } from './SpectatorGame.tsx';

export function GameSession(props: {
  gameId: string;
  /** The state from the HTTP join or read; none when watching a waiting game from its preview. */
  initial?: GameSnapshot;
  /** Said once in the spectator view (e.g. after losing the race for the seat). */
  notice?: string;
  onAuthFailed(reason?: SignOutReason): void;
  /** No live game with this id any more: the page takes over (see GamePage.tsx). */
  onGone(whileAway: boolean): void;
}) {
  const { gameId, onGone } = props;
  const socket = useGameSocket({
    gameId,
    initial: props.initial,
    onAuthFailed: props.onAuthFailed,
  });
  const player = asPlayerSocket(socket);

  // The player's view handles "not live" itself (useLiveGame); here it is for spectators.
  const { status, lostAt } = socket;
  const watching = player === undefined;
  useEffect(() => {
    if (watching && status === 'not-found') onGone(lostAt !== undefined);
  }, [watching, status, onGone, lostAt]);

  if (player) return <LiveGame gameId={gameId} socket={player} onGone={onGone} />;
  if (status === 'private') return <GameRefusal gameId={gameId} kind="private" />;
  if (status === 'full') return <GameRefusal gameId={gameId} kind="full" />;
  // You have a game of your own (4431): even while watching, the view gives way (#163).
  if (status === 'playing-elsewhere') return <PlayingElsewhere gameId={gameId} />;
  if (!socket.snapshot) return <Spinner label="Connecting to the game…" />;
  return (
    <SpectatorGame
      gameId={gameId}
      socket={socket}
      snapshot={socket.snapshot}
      notice={props.notice}
      onAuthFailed={props.onAuthFailed}
    />
  );
}
