/**
 * The parts of the game page that only games against the computer have (GitHub issue #60):
 * the thinking indicator, Take back, the note after coming back, and the result panel's
 * Play again / Change settings and notes. LiveGame.tsx places them.
 */
import { Link, useNavigate } from 'react-router';
import type { BotView, Color, GameView } from '../../../entities/game/index.ts';
import {
  RefusalNotice,
  saveBotSettings,
  settingsOfGame,
  toRequest,
  useStartBotGame,
} from '../../bot/index.ts';
import { Alert, Button, buttonClassName } from '../../../shared/ui/index.ts';
import { botShortName } from '../lib/botName.ts';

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

/** After coming back to a bot game: what happens while you're away. */
export function BackFromAwayNotice(props: { awayLimitMs: number }) {
  const minutes = Math.round(props.awayLimitMs / 60_000);
  return (
    <Alert tone="neutral">
      Welcome back. A game against the computer ends if you&apos;re away for {minutes} minutes, and
      your clock keeps running while you&apos;re gone.
    </Alert>
  );
}

/** Under the result: why an aborted game doesn't count, and takebacks. */
export function BotResultNotes(props: { game: GameView }) {
  const { result, takebacks } = props.game;
  return (
    <>
      {result?.reason === 'aborted' && result.abortedBecause === 'engine_failure' && (
        <p className="text-sm text-stone-300">Sorry!</p>
      )}
      {takebacks > 0 && result?.reason !== 'aborted' && (
        <p className="text-sm text-stone-400">
          Played with {takebacks} {takebacks === 1 ? 'takeback' : 'takebacks'}: not counted in your
          record.
        </p>
      )}
    </>
  );
}

/** After a bot game: Play again with the same settings, one click (refusals as in the setup). */
export function BotPlayAgain(props: { bot: BotView; yourColor: Color }) {
  const starter = useStartBotGame();
  const settings = settingsOfGame(props.bot, props.yourColor);
  return (
    <>
      <RefusalNotice refusal={starter.refusal} busySecondsLeft={starter.busySecondsLeft} />
      <Button
        variant="success"
        busy={starter.starting}
        disabled={starter.mustWait}
        onClick={() => starter.start(toRequest(settings), () => saveBotSettings(settings))}
      >
        {starter.starting ? 'Starting…' : '⟳ Play again'}
      </Button>
    </>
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
