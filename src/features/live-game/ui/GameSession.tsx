/**
 * One game's connection, and the view for your role in it (Quick-Chess/QuickChess_Backend#201):
 * the player's view (LiveGame) or the spectator's (SpectatorGame).
 *
 * The connection lives here, above both views, so a spectator who takes the empty seat keeps it:
 * the server switches the connection to a player's and its next state has their colour, and this
 * component swaps the view. There is one connection per game, opened only while the game is
 * waiting or live.
 *
 * Opening the same game on another device or tab takes it over (backend #220): this connection
 * ends with 'opened-elsewhere', for a player and a spectator alike, and OpenedElsewhere offers to
 * take it back here, which starts a new connection (a new key).
 *
 * Someone who isn't one of the game's players is offered its seat or watching once connected
 * (backend #222: there is no HTTP join). The choice made on the page (`intent`, GamePage.tsx) is
 * sent as soon as it is offered; if it no longer is (someone else just took the seat), or none was
 * made, SeatOffer asks. A private game whose seat went first ends with "Someone just took the
 * seat" (the server's GAME_FULL, then 4403).
 *
 * No board until the server accepts the connection ('authenticated', GitHub issue #141): the
 * first connection shows "Connecting to the game…", for a player and a spectator alike. After a
 * drop the board stays, locked, while it reconnects (useLiveGame `connected`).
 */
import { useEffect, useRef, useState } from 'react';
import { Spinner } from '../../../shared/ui/index.ts';
import type { SignOutReason } from '../../auth/index.ts';
import {
  asPlayerSocket,
  useGameSocket,
  type GameSnapshot,
  type SocketOffer,
} from '../socket/useGameSocket.ts';
import { GameRefusal } from './GameRefusal.tsx';
import { SeatOffer } from './SeatOffer.tsx';
import { LiveGame } from './LiveGame.tsx';
import { OpenedElsewhere } from './OpenedElsewhere.tsx';
import { PlayingElsewhere } from './PlayingElsewhere.tsx';
import { SpectatorGame } from './SpectatorGame.tsx';

interface GameSessionProps {
  gameId: string;
  /** The state from the HTTP join or read; none when watching a waiting game from its preview. */
  initial?: GameSnapshot;
  /** Said once in the spectator view. */
  notice?: string;
  /**
   * Not one of its players yet (backend #222): what was chosen on the page, sent when the server
   * offers it ('join' the empty seat, or 'watch'). None for a player.
   */
  intent?: Intent;
  onAuthFailed(reason?: SignOutReason): void;
  /** No live game with this id any more: the page takes over (see GamePage.tsx). */
  onGone(whileAway: boolean): void;
}

type Intent = 'join' | 'watch';

/** "Someone else took the seat first" (a lost race to join). */
const SEAT_TAKEN = 'Someone just took the seat. You can still watch.';

/** Whether the server's offer allows this choice. */
function allows(offer: SocketOffer, intent: Intent): boolean {
  return intent === 'join' ? offer.kind === 'join' : offer.kind === 'watch' || offer.canWatch;
}

export function GameSession(props: GameSessionProps) {
  // Each attempt is a new connection: "Play here" after a takeover starts the next one.
  const [attempt, setAttempt] = useState(0);
  return (
    <GameConnection
      key={attempt}
      {...props}
      // A new connection starts from the server's state, not the one the page opened with.
      // ("Play here" for someone who isn't a player yet: the same choice, offered again.)
      initial={attempt === 0 ? props.initial : undefined}
      onUseHere={() => setAttempt((n) => n + 1)}
    />
  );
}

function GameConnection(props: GameSessionProps & { onUseHere(): void }) {
  const { gameId, onGone } = props;
  const socket = useGameSocket({
    gameId,
    initial: props.initial,
    onAuthFailed: props.onAuthFailed,
  });
  const player = asPlayerSocket(socket);

  // Not in the game yet (#222): the choice, sent once per offer that allows it.
  const [intent, setIntent] = useState<Intent | undefined>(props.intent);
  const { offer } = socket;
  const answered = useRef<SocketOffer>(undefined);
  const { join, watch } = socket;
  useEffect(() => {
    if (!offer || !intent || answered.current === offer || !allows(offer, intent)) return;
    answered.current = offer; // once per offer, however often this runs
    if (intent === 'join') join();
    else watch();
  }, [offer, intent, join, watch]);
  // Chose to join, then offered only watching: the seat went to someone else first. Kept after
  // the offer is answered, for the spectator view.
  const [lostSeat, setLostSeat] = useState(false);
  if (!lostSeat && offer && intent === 'join' && !allows(offer, 'join')) setLostSeat(true);

  // The player's view handles "not live" itself (useLiveGame); here it is for spectators.
  const { status, lostAt } = socket;
  const watching = player === undefined;
  useEffect(() => {
    if (watching && status === 'not-found') onGone(lostAt !== undefined);
  }, [watching, status, onGone, lostAt]);

  // Taken over by another device or tab (4410): for a player and a spectator alike.
  if (status === 'opened-elsewhere') {
    return <OpenedElsewhere gameId={gameId} watching={watching} onUseHere={props.onUseHere} />;
  }
  // Not accepted yet (#141): nothing to show or press until then.
  if (status === 'connecting') {
    return <Spinner label={intent === 'join' ? 'Joining…' : 'Connecting to the game…'} />;
  }
  if (player) return <LiveGame gameId={gameId} socket={player} onGone={onGone} />;
  if (status === 'private') {
    // A private game's seat went to someone else first: the server said GAME_FULL, then 4403.
    const taken = intent === 'join' && socket.error?.code === 'GAME_FULL';
    return <GameRefusal gameId={gameId} kind={taken ? 'taken' : 'private'} />;
  }
  if (status === 'full') return <GameRefusal gameId={gameId} kind="full" />;
  // You have a game of your own (4431): even while watching, the view gives way (#163).
  if (status === 'playing-elsewhere') return <PlayingElsewhere gameId={gameId} />;
  if (offer && !(intent && allows(offer, intent))) {
    return (
      <SeatOffer
        gameId={gameId}
        offer={offer}
        notice={lostSeat ? SEAT_TAKEN : undefined}
        onJoin={() => setIntent('join')}
        onWatch={() => setIntent('watch')}
      />
    );
  }
  if (!socket.snapshot) {
    return <Spinner label={intent === 'join' ? 'Joining…' : 'Connecting to the game…'} />;
  }
  return (
    <SpectatorGame
      gameId={gameId}
      socket={socket}
      snapshot={socket.snapshot}
      notice={lostSeat ? SEAT_TAKEN : props.notice}
      onAuthFailed={props.onAuthFailed}
    />
  );
}
