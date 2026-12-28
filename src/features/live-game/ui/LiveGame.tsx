/**
 * The live part of the game page: the board, clocks and controls, kept up to date over the
 * game's connection. Opened by GameSession.tsx, which holds the connection (a spectator who takes
 * the seat arrives here on the same one, backend #201). The logic is in useLiveGame
 * (hooks/useLiveGame.ts); this file only lays it out.
 *
 * Waiting for an opponent (frontend #202): your private game shows "Cancel game", and a Play
 * search (Quick-Chess/QuickChess_Backend#242) shows the searching screen instead of the board
 * (Searching.tsx), both only while connected. A cancel goes back to the lobby, which says so.
 */
import { useEffect, useState, type KeyboardEvent } from 'react';
import { Link, useNavigate } from 'react-router';
import {
  AssistedBadge,
  describeHint,
  GameBoard,
  MoveReplay,
  pastGameLink,
  statusText,
  VisibilityBadge,
  WatchingCount,
  youAreInCheck,
} from '../../../entities/game/index.ts';
import { toUserMessage } from '../../../shared/lib/errors.ts';
import { Alert } from '../../../shared/ui/index.ts';
import { useLiveGame, type LiveGameOptions, type LiveGameState } from '../hooks/useLiveGame.ts';
import { Confetti } from './Confetti.tsx';
import { DrawControls } from './GameControls.tsx';
import {
  ConnectionBadge,
  CopyLinkButton,
  SoundToggle,
  VibrationToggle,
} from './GameHeaderButtons.tsx';
import { GameOverPanel } from './GameOverPanel.tsx';
import { CancelWaitingGame } from './CancelWaitingGame.tsx';
import { LeaveGameGuard } from './LeaveGameGuard.tsx';
import { lobbyNoticeState } from './lobbyNotice.ts';
import { SearchEnded, Searching } from './Searching.tsx';
import { PlayerBar } from './PlayerBar.tsx';
import { ResignControl } from './ResignControl.tsx';
import {
  BackFromAwayNotice,
  BotChangeSettings,
  BotAnalyse,
  BotPlayAgain,
  BotResultNotes,
  BotThinking,
  HintControl,
  TakebackControl,
} from './BotGameParts.tsx';

export function LiveGame(props: LiveGameOptions) {
  const live = useLiveGame(props);
  const {
    socket,
    game,
    yourColor,
    opponentColor,
    closedWhileWaiting,
    searching,
    searchEnded,
    receivedAt,
    connectionEnded,
    connected,
    moveNotDelivered,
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
    bot,
    botThinking,
    awayLimitMs,
    backFromAway,
    canTakeBack,
    hint,
    hintsLeft,
    hintWaiting,
    hintError,
    canHint,
    requestHint,
  } = live;
  // A game between people (Quick-Chess/QuickChess_Backend#177): "View board" opens the saved game
  // from Past games. The connection has closed with the end; the server holds only live games.
  const navigate = useNavigate();
  const viewSavedGame = () => navigate(pastGameLink(game.gameId));
  // Cancelled here (frontend #202): the leave guard lets go, then the lobby says so. In an effect,
  // so the guard has re-rendered without its question before the page leaves.
  const [cancelled, setCancelled] = useState(false);
  const cancelledNotice = game.matchmaking ? 'Search cancelled.' : 'Game cancelled.';
  useEffect(() => {
    if (cancelled) void navigate('/lobby', { state: lobbyNoticeState(cancelledNotice) });
  }, [cancelled, cancelledNotice, navigate]);
  const waiting = game.status === 'waiting' && !closedWhileWaiting && !cancelled;
  // Backspace on the board takes back, in a bot game (#60).
  function onBoardKey(event: KeyboardEvent<HTMLDivElement>) {
    if (event.key === 'Backspace' && canTakeBack) {
      event.preventDefault();
      socket.takeback();
    }
  }

  if (searchEnded) return <SearchEnded why={searchEnded} />;
  if (searching) {
    return (
      <>
        <LeaveGameGuard gameId={props.gameId} waiting={!cancelled} active={false} search />
        <Searching
          game={game}
          receivedAt={receivedAt}
          connected={connected}
          onCancelled={() => setCancelled(true)}
        />
      </>
    );
  }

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
        waiting={waiting}
        active={game.status === 'active' && !connectionEnded}
        awayLimit={awayText(awayLimitMs)}
        clockRuns={bot !== null}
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
          showPresence={!bot}
          bot={bot ?? undefined}
          thinking={botThinking}
        />
        {bot && <BotThinking bot={bot} thinking={botThinking} />}
        <div
          className="relative"
          // A bot game: the board takes focus, so Backspace there takes back.
          {...(bot && {
            tabIndex: 0,
            role: 'group',
            'aria-label': 'Board',
            'aria-keyshortcuts': 'Backspace',
            onKeyDown: onBoardKey,
          })}
        >
          <GameBoard
            fen={reviewing ? replay.fen : displayFen}
            orientation={yourColor}
            canMoveAs={myTurn ? yourColor : null}
            lastMove={reviewing ? replay.lastMove : lastMove}
            hint={reviewing ? undefined : hint}
            onMove={onMove}
          />
          {game.status === 'finished' &&
            game.result &&
            !resultClosed &&
            (bot ? (
              <GameOverPanel
                result={game.result}
                yourColor={yourColor}
                bot={bot}
                visibility={game.visibility}
                gameId={game.gameId}
                saved={socket.saved}
                onClose={closeResult}
                closeLabel="Review"
                footer={<BotChangeSettings bot={bot} yourColor={yourColor} primary />}
              >
                <BotResultNotes game={game} />
                <BotPlayAgain bot={bot} yourColor={yourColor} visibility={game.visibility} />
                {game.moves.length > 0 && <BotAnalyse gameId={game.gameId} />}
              </GameOverPanel>
            ) : (
              <GameOverPanel
                result={game.result}
                yourColor={yourColor}
                visibility={game.visibility}
                gameId={game.gameId}
                saved={socket.saved}
                // Not saved (#221): no past game to open; Close leaves the final board here.
                onClose={socket.saved === false ? closeResult : viewSavedGame}
                closeLabel={socket.saved === false ? 'Close' : 'View board'}
                closeOnBackdrop
              />
            ))}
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
          {/* A bot game's link is of no use to anyone else. */}
          {!closedWhileWaiting && !bot && <CopyLinkButton />}
          <SoundToggle />
          <VibrationToggle />
          <ConnectionBadge status={socket.status} />
          {/* Takebacks or hints were used: this game won't count (#128). */}
          {bot && game.assisted && <AssistedBadge />}
          <VisibilityBadge visibility={game.visibility} />
          {/* How many watch (backend #201): the number, never who. */}
          <WatchingCount count={socket.spectators} />
        </div>
        {game.status === 'waiting' && game.visibility === 'public' && !closedWhileWaiting && (
          <p className="text-sm text-ink-muted">
            The link invites a player. Anyone can watch from Spectate.
          </p>
        )}
        {waiting && connected && (
          <CancelWaitingGame
            gameId={game.gameId}
            label="Cancel game"
            onCancelled={() => setCancelled(true)}
          />
        )}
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

        {/* A bot game after "Review": Play again and Change settings under the result. */}
        {reviewing && bot && (
          <div className="flex flex-wrap items-center gap-2">
            <BotPlayAgain bot={bot} yourColor={yourColor} visibility={game.visibility} />
            {game.moves.length > 0 && <BotAnalyse gameId={game.gameId} />}
            <BotChangeSettings bot={bot} yourColor={yourColor} />
          </div>
        )}

        {firstMoveLeft !== undefined && !bot && (
          <p className="text-sm text-amber-300">
            {game.turn === yourColor
              ? 'Make your first move'
              : `${cap(game.turn)} must make their first move`}{' '}
            within {Math.ceil(firstMoveLeft / 1000)} s, or{' '}
            {game.turn === yourColor ? 'you lose' : 'they lose'}.
          </p>
        )}
        {/* Against the computer a missed opening move aborts the game (no loss, #61). */}
        {firstMoveLeft !== undefined && bot && game.turn === yourColor && (
          <p className="text-sm text-amber-300">
            Make your first move within {Math.ceil(firstMoveLeft / 1000)} s, or the game is called
            off.
          </p>
        )}
        {backFromAway && bot && (
          <BackFromAwayNotice awayLimitMs={awayLimitMs} bot={bot} botMove={backFromAway.botMove} />
        )}

        {error && <Alert tone="error">{toUserMessage(error, { context: 'action' })}</Alert>}
        {/* No answer to your move in time (#1): it was taken back on the board. */}
        {moveNotDelivered && <Alert tone="error">Move not delivered. Try again.</Alert>}

        {showActions && (
          <div
            role="toolbar"
            aria-label="Game actions"
            className="fixed inset-x-0 bottom-0 z-30 flex flex-wrap items-center justify-center gap-2 border-t border-line bg-canvas/95 px-3 pt-3 pb-[calc(env(safe-area-inset-bottom)+0.75rem)] backdrop-blur md:static md:z-auto md:block md:space-y-2 md:border-0 md:bg-transparent md:p-0 md:backdrop-blur-none short-landscape:static short-landscape:block short-landscape:space-y-2 short-landscape:border-0 short-landscape:bg-transparent short-landscape:p-0"
          >
            {/* No draw offers against the computer (#171): Resign, or an automatic draw. */}
            {!bot && (
              <DrawControls
                game={game}
                yourColor={yourColor}
                socket={socket}
                connected={connected}
              />
            )}
            {bot && (
              <TakebackControl
                enabled={canTakeBack}
                takebacks={game.takebacks}
                onTakeBack={socket.takeback}
              />
            )}
            {bot && hintsLeft !== null && (
              <HintControl
                hintsLeft={hintsLeft}
                enabled={canHint}
                waiting={hintWaiting}
                assisted={game.assisted}
                hintText={hint && describeHint(game.fen, hint)}
                error={hintError}
                onRequest={requestHint}
              />
            )}
            {/* While answering the opponent's draw offer, only Accept / Decline are shown;
                Resign comes back once the offer is answered (or a move ends it). */}
            {!answeringDraw && <ResignControl onResign={socket.resign} disabled={!connected} />}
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
    awayLimitMs,
  } = live;
  const limit = awayText(awayLimitMs);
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
          Connection lost. Reconnecting… If you're not back within {limit}, you lose.
          {youAwayLeft !== undefined && ` (${Math.ceil(youAwayLeft / 1000)} s left)`}
        </Alert>
      )}
      {status === 'limited' && (
        <Alert tone="danger">
          Too many actions or open tabs. Wait a moment and reload the page.
          {/* The server's 1-minute away rule runs once no tab of yours has the game open. */}
          {game.status === 'active' &&
            ` If no other tab has this game open, you lose unless you're back within ${limit}.`}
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

/** "1 minute", "5 minutes". */
const awayText = (ms: number) => {
  const minutes = Math.round(ms / 60_000);
  return `${minutes} ${minutes === 1 ? 'minute' : 'minutes'}`;
};
