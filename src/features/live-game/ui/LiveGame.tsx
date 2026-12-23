/**
 * The live part of the game page: the board, clocks and controls, kept up to date over the
 * game's connection. Opened by GamePage.tsx after the HTTP join. The logic is in useLiveGame
 * (hooks/useLiveGame.ts); this file only lays it out.
 */
import { Link } from 'react-router';
import { GameBoard, MoveReplay, statusText, youAreInCheck } from '../../../entities/game/index.ts';
import { toUserMessage } from '../../../shared/lib/errors.ts';
import { Alert } from '../../../shared/ui/index.ts';
import { CreateGameForm } from '../../lobby/index.ts';
import { useLiveGame, type LiveGameOptions, type LiveGameState } from '../hooks/useLiveGame.ts';
import { Confetti } from './Confetti.tsx';
import { DrawControls, RematchControls } from './GameControls.tsx';
import {
  ConnectionBadge,
  CopyLinkButton,
  SoundToggle,
  VibrationToggle,
} from './GameHeaderButtons.tsx';
import { GameOverPanel } from './GameOverPanel.tsx';
import { LeaveGameGuard } from './LeaveGameGuard.tsx';
import { PlayerBar } from './PlayerBar.tsx';
import { ResignControl } from './ResignControl.tsx';

export function LiveGame(props: LiveGameOptions) {
  const live = useLiveGame(props);
  const {
    socket,
    game,
    yourColor,
    opponentColor,
    closedWhileWaiting,
    connectionEnded,
    endedLive,
    youWon,
    reviewing,
    replay,
    resultClosed,
    closeResult,
    clockOf,
    displayFen,
    myTurn,
    lastMove,
    onMove,
    firstMoveLeft,
    answeringDraw,
    error,
    showActions,
  } = live;

  return (
    // Phones: the board fills the width, the actions sit in a bar at the bottom (thumb reach);
    // wider screens and phones turned sideways: the side panel next to the board (#67).
    <section
      className={`grid gap-4 sm:gap-6 md:grid-cols-[minmax(0,560px)_minmax(0,1fr)] short-landscape:grid-cols-[auto_minmax(0,1fr)] ${
        showActions ? 'pb-24 md:pb-0 short-landscape:pb-0' : ''
      }`}
    >
      {/* Leaving asks first while there is something to lose: a waiting game is cancelled, an
          active one is lost after 1 minute away (#74). A closed game asks nothing. */}
      <LeaveGameGuard
        gameId={props.gameId}
        waiting={game.status === 'waiting' && !closedWhileWaiting}
        active={game.status === 'active' && !connectionEnded}
      />
      {/* ── Board ─────────────────────────────────────────────────────── */}
      {/* Sideways phones: the board column as wide as the height allows (bars included). */}
      <div className="space-y-3 short-landscape:w-[calc(100dvh-9rem)] short-landscape:min-w-56">
        <PlayerBar
          player={game[opponentColor]}
          color={opponentColor}
          ms={clockOf(opponentColor)}
          running={game.clock.running === opponentColor}
          connected={socket.opponentConnected}
          showPresence
        />
        <div className="relative">
          <GameBoard
            fen={reviewing ? replay.fen : displayFen}
            orientation={yourColor}
            canMoveAs={myTurn ? yourColor : null}
            lastMove={reviewing ? replay.lastMove : lastMove}
            onMove={onMove}
          />
          {game.status === 'finished' && game.result && !resultClosed && (
            <GameOverPanel result={game.result} yourColor={yourColor} onClose={closeResult}>
              <RematchControls
                game={game}
                yourColor={yourColor}
                socket={socket}
                connectionEnded={connectionEnded}
              />
            </GameOverPanel>
          )}
        </div>
        <PlayerBar
          player={game[yourColor]}
          color={yourColor}
          ms={clockOf(yourColor)}
          running={game.clock.running === yourColor}
          you
        />

        {reviewing && game.moves.length > 0 && (
          <MoveReplay
            moves={game.moves}
            ply={replay.ply}
            lastPly={replay.lastPly}
            onSelect={replay.go}
          />
        )}

        {/* Under the board, where the player is looking: the connection notices. */}
        <ConnectionNotices live={live} />
      </div>

      {/* ── Side panel ────────────────────────────────────────────────── */}
      <div className="space-y-4">
        <div className="flex flex-wrap items-center gap-3">
          <h1 className="text-xl font-semibold">
            Game <span className="font-mono">{game.gameId}</span>
          </h1>
          {/* The link of a closed game no longer works. */}
          {!closedWhileWaiting && <CopyLinkButton />}
          <SoundToggle />
          <VibrationToggle />
          <ConnectionBadge status={socket.status} />
        </div>
        {endedLive && youWon && <Confetti />}

        {/* The status line changes on every move: shown, not announced (the board and the
            notices above are). */}
        <Alert
          announce={false}
          small={false}
          tone={
            game.status === 'finished'
              ? 'warning'
              : youAreInCheck(game, yourColor)
                ? 'danger'
                : 'neutral'
          }
        >
          {closedWhileWaiting
            ? 'This game was closed before anyone joined.'
            : statusText(game, yourColor)}
        </Alert>

        {/* After "View board": under the result, Rematch and the New game form (the lobby's),
            so the next game starts from here without going through the lobby. */}
        {reviewing && (
          <>
            <div className="flex flex-wrap items-center gap-2">
              <RematchControls
                game={game}
                yourColor={yourColor}
                socket={socket}
                connectionEnded={connectionEnded}
              />
            </div>
            <CreateGameForm onAuthFailed={props.onAuthFailed} />
          </>
        )}

        {firstMoveLeft !== undefined && (
          <p className="text-sm text-amber-300">
            {game.turn === yourColor
              ? 'Make your first move'
              : `${cap(game.turn)} must make their first move`}{' '}
            within {Math.ceil(firstMoveLeft / 1000)} s, or{' '}
            {game.turn === yourColor ? 'you lose' : 'they lose'}.
          </p>
        )}

        {error && <Alert tone="error">{toUserMessage(error, { context: 'action' })}</Alert>}

        {showActions && (
          <div
            role="toolbar"
            aria-label="Game actions"
            className="fixed inset-x-0 bottom-0 z-30 flex flex-wrap items-center justify-center gap-2 border-t border-line bg-canvas/95 px-3 pt-3 pb-[calc(env(safe-area-inset-bottom)+0.75rem)] backdrop-blur md:static md:z-auto md:block md:space-y-2 md:border-0 md:bg-transparent md:p-0 md:backdrop-blur-none short-landscape:static short-landscape:block short-landscape:space-y-2 short-landscape:border-0 short-landscape:bg-transparent short-landscape:p-0"
          >
            <DrawControls game={game} yourColor={yourColor} socket={socket} />
            {/* While answering the opponent's draw offer, only Accept / Decline are shown;
                Resign comes back once the offer is answered (or a move ends it). */}
            {!answeringDraw && <ResignControl onResign={socket.resign} />}
          </div>
        )}
      </div>
    </section>
  );
}

/** Under the board: the opponent away, you away, too many actions, too old, closed. */
function ConnectionNotices({ live }: { live: LiveGameState }) {
  const {
    game,
    opponentColor,
    opponentAwayLeft,
    youAreAway,
    youAwayLeft,
    status,
    closedWhileWaiting,
  } = live;
  return (
    <>
      {opponentAwayLeft !== undefined && (
        <Alert tone="warning">
          {`${cap(opponentColor)} disconnected. Waiting for them to reconnect… (${Math.ceil(
            opponentAwayLeft / 1000,
          )} s)`}
        </Alert>
      )}
      {youAreAway && (
        <Alert tone="danger">
          Connection lost. Reconnecting… If you're not back within 1 minute, you lose.
          {youAwayLeft !== undefined && ` (${Math.ceil(youAwayLeft / 1000)} s left)`}
        </Alert>
      )}
      {status === 'limited' && (
        <Alert tone="danger">
          Too many actions or open tabs. Wait a moment and reload the page.
          {/* The server's 1-minute away rule runs once no tab of yours has the game open. */}
          {game.status === 'active' &&
            " If no other tab has this game open, you lose unless you're back within 1 minute."}
        </Alert>
      )}
      {status === 'outdated' && (
        <Alert tone="danger">This version of the app is too old. Update it to keep playing.</Alert>
      )}
      {closedWhileWaiting && (
        <Alert tone="neutral" announce="urgent">
          This game was closed.{' '}
          <Link to="/lobby" className="text-accent-strong underline">
            Start a new one from the lobby
          </Link>
          .
        </Alert>
      )}
    </>
  );
}

const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
