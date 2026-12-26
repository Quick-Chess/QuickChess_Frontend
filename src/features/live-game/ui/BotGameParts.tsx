/**
 * The parts of the game page that only games against the computer have (GitHub issue #60):
 * the thinking indicator, Take back, Hint (#128), the note after coming back, and the result
 * panel's Play again / Change settings and notes. LiveGame.tsx places them.
 */
import { useState } from 'react';
import { Link, useNavigate } from 'react-router';
import {
  analysisLink,
  botShortName,
  type BotView,
  type Color,
  type Visibility,
  type GameView,
} from '../../../entities/game/index.ts';
import {
  RefusalNotice,
  saveBotSettings,
  settingsOfGame,
  toRequest,
  useBotCatalog,
  useStartBotGame,
} from '../../bot/index.ts';
import { deviceSetting } from '../../../shared/lib/deviceSetting.ts';
import { toUserMessage } from '../../../shared/lib/errors.ts';
import { AlertDialog, Alert, Button, buttonClassName } from '../../../shared/ui/index.ts';
import type { SocketError } from '../socket/useGameSocket.ts';

/** "Don't ask again" on the hint's first-use question, kept on this device. */
export const HINT_NO_CONFIRM_KEY = 'quickchess.hintNoConfirm';
const skipHintQuestion = deviceSetting(HINT_NO_CONFIRM_KEY, false);

/**
 * "Stockfish is thinking…" while it's the computer's move. A polite live region that is always
 * there in a bot game (a region added at the moment it speaks is often not read out).
 */
export function BotThinking(props: { bot: BotView; thinking: boolean }) {
  return (
    <p role="status" aria-live="polite" className="min-h-5 text-sm text-stone-300">
      {props.thinking && (
        <>
          <span
            aria-hidden="true"
            className="mr-2 inline-flex gap-1 align-middle motion-reduce:hidden"
          >
            <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-stone-300" />
            <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-stone-300 [animation-delay:150ms]" />
            <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-stone-300 [animation-delay:300ms]" />
          </span>
          {botShortName(props.bot)} is thinking…
        </>
      )}
    </p>
  );
}

/**
 * Take back: on your turn the computer's last move and yours; while it thinks, your last move.
 * Shown in bot games while they're played; disabled when there's nothing of yours to undo (or
 * one is on its way). `Backspace` on the board does the same (LiveGame).
 */
export function TakebackControl(props: {
  enabled: boolean;
  takebacks: number;
  onTakeBack(): void;
}) {
  return (
    <span className="inline-flex items-center gap-2">
      <Button
        size="sm"
        onClick={props.onTakeBack}
        disabled={!props.enabled}
        aria-keyshortcuts="Backspace"
        title="Take back your last move (Backspace on the board)"
      >
        ↶ Take back
      </Button>
      {props.takebacks > 0 && (
        <span className="text-sm text-stone-400">Takebacks: {props.takebacks}</span>
      )}
    </span>
  );
}

/**
 * Hint (#128): the engine's best move for you, shown on the board. The count is the server's;
 * disabled on the computer's move, while a hint is on its way or shown, after the game and at 0.
 * Before a game becomes assisted, it asks first (unless "Don't ask again" was ticked). The
 * hint, or why there is none, is read out politely; a refusal that may work later offers Try again.
 */
export function HintControl(props: {
  hintsLeft: number;
  enabled: boolean;
  waiting: boolean;
  /** The game is already assisted: nothing more to warn about. */
  assisted: boolean;
  /** The hint shown now, in words ("knight from g1 to f3"). */
  hintText?: string;
  error?: SocketError;
  onRequest(): void;
}) {
  const skipQuestion = skipHintQuestion.use();
  const [asking, setAsking] = useState(false);
  const [dontAsk, setDontAsk] = useState(false);
  const retryable = isRetryable(props.error);

  function onClick() {
    if (props.assisted || skipQuestion) props.onRequest();
    else setAsking(true);
  }

  return (
    <span className="inline-flex flex-wrap items-center gap-2">
      <Button
        size="sm"
        onClick={onClick}
        disabled={!props.enabled}
        busy={props.waiting}
        title="Show the computer's best move for you"
      >
        Hint ({props.hintsLeft} left)
      </Button>
      {/* Always there, so screen readers read what appears in it. */}
      <span role="status" aria-live="polite" className="text-sm text-ink-muted">
        {props.error
          ? toUserMessage(props.error, { context: 'action' })
          : props.hintText && `Hint: ${props.hintText}`}
      </span>
      {retryable && props.enabled && (
        <Button size="sm" variant="ghost" onClick={props.onRequest}>
          Try again
        </Button>
      )}
      <AlertDialog
        open={asking}
        title="Use a hint?"
        description="Using a hint means this game won't count toward your record."
        cancelLabel="Cancel"
        confirmLabel="Use hint"
        confirmVariant="primary"
        onClose={() => setAsking(false)}
        onConfirm={() => {
          if (dontAsk) skipHintQuestion.set(true);
          setAsking(false);
          props.onRequest();
        }}
      >
        <label className="flex items-center gap-2 text-sm">
          <input
            type="checkbox"
            checked={dontAsk}
            onChange={(event) => setDontAsk(event.target.checked)}
            className="accent-accent"
          />
          Don&apos;t ask again
        </label>
      </AlertDialog>
    </span>
  );
}

/** HINT_NOT_AVAILABLE with details.retryable: the queue was full or the position changed. */
function isRetryable(error: SocketError | undefined): boolean {
  const details = error?.details;
  return (
    typeof details === 'object' &&
    details !== null &&
    'retryable' in details &&
    details.retryable === true
  );
}

/**
 * After coming back to a bot game (#61, #131): what the computer played meanwhile, if it moved,
 * and the away rule. Shown until your next move.
 */
export function BackFromAwayNotice(props: { awayLimitMs: number; bot: BotView; botMove?: string }) {
  const minutes = Math.round(props.awayLimitMs / 60_000);
  return (
    <Alert tone="neutral">
      Welcome back.
      {props.botMove && (
        <>
          {' '}
          {botShortName(props.bot)} played <strong>{props.botMove}</strong> while you were away.
        </>
      )}{' '}
      A game against the computer ends if you&apos;re away for {minutes} minutes, and your clock
      keeps running while you&apos;re gone.
    </Alert>
  );
}

/** Under the result: why an aborted game doesn't count, and what made it assisted. */
export function BotResultNotes(props: { game: GameView }) {
  const { result, takebacks, hintsUsed, assisted } = props.game;
  const help = [
    takebacks > 0 && `${takebacks} ${takebacks === 1 ? 'takeback' : 'takebacks'}`,
    hintsUsed > 0 && `${hintsUsed} ${hintsUsed === 1 ? 'hint' : 'hints'}`,
  ].filter(Boolean);
  return (
    <>
      {result?.reason === 'aborted' && result.abortedBecause === 'engine_failure' && (
        <p className="text-sm text-stone-300">Sorry!</p>
      )}
      {(assisted || help.length > 0) && result?.reason !== 'aborted' && (
        <p className="text-sm text-stone-400">
          Assisted game: not counted
          {help.length > 0 && ` (played with ${help.join(' and ')})`}.
        </p>
      )}
    </>
  );
}

/** After a bot game: Play again with the same settings, one click (refusals as in the setup). */
/** Play again: the same opponent, colour and visibility (backend #201) as this game. */
export function BotPlayAgain(props: { bot: BotView; yourColor: Color; visibility: Visibility }) {
  const starter = useStartBotGame();
  const settings = settingsOfGame(props.bot, props.yourColor);
  // The level is sent as its character (#127): the catalogue's (usually cached), or until it has
  // answered (or an older server has none), this game's own character.
  const { characterId, level } = props.bot;
  const catalogCharacters = useBotCatalog().data?.characters ?? [];
  const characters =
    catalogCharacters.length > 0
      ? catalogCharacters
      : characterId && level !== null
        ? [{ id: characterId, level }]
        : [];
  return (
    <>
      <RefusalNotice refusal={starter.refusal} busySecondsLeft={starter.busySecondsLeft} />
      <Button
        variant="success"
        busy={starter.starting}
        disabled={starter.mustWait}
        onClick={() =>
          starter.start(toRequest(settings, characters, props.visibility), () =>
            saveBotSettings(settings),
          )
        }
      >
        {starter.starting ? 'Starting…' : '⟳ Play again'}
      </Button>
    </>
  );
}

/**
 * "Analyse" (#130): the finished game on the device's engine. The page waits a moment if the
 * game isn't saved yet (the server saves it as the game ends).
 */
export function BotAnalyse(props: { gameId: string }) {
  return (
    <Link to={analysisLink(props.gameId)} className={buttonClassName({ className: 'px-3' })}>
      Analyse
    </Link>
  );
}

/** "Change settings": the setup, filled in with this game's settings. */
export function BotChangeSettings(props: { bot: BotView; yourColor: Color; primary?: boolean }) {
  const navigate = useNavigate();
  return (
    <Link
      to="/play/computer"
      onClick={(event) => {
        // The setup reads the remembered settings: make them this game's first.
        event.preventDefault();
        saveBotSettings(settingsOfGame(props.bot, props.yourColor));
        navigate('/play/computer');
      }}
      className={buttonClassName({
        variant: props.primary ? 'primary' : 'secondary',
        className: 'px-3',
      })}
    >
      Change settings
    </Link>
  );
}
