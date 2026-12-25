/**
 * The analysis screen's parts (GitHub issue #130): the evaluation bar and graph, the move list
 * with classifications, the players' accuracy, the key moments, the verdict on the move shown
 * and the progress line.
 */
import { Button } from '../../../shared/ui/index.ts';
import type { Color } from '../../../entities/game/index.ts';
import { describeEval, formatEval, winChance, type PositionEval } from '../lib/evaluation.ts';
import { lineToSan, type MoveReview, type PlayerSummary } from '../lib/review.ts';
import { CLASSIFICATIONS, CLASSIFICATION_ORDER } from './classifications.ts';

// ── Evaluation bar ───────────────────────────────────────────────────────────

/** White's share from the bottom (or the top when the board is turned for Black). */
export function EvalBar(props: { evaluation?: PositionEval; orientation: Color }) {
  const { evaluation, orientation } = props;
  const white = evaluation ? winChance(evaluation) : 50;
  return (
    <div
      role="img"
      aria-label={
        evaluation ? `Evaluation: ${describeEval(evaluation)}` : 'Evaluation: not analysed yet'
      }
      className={`relative flex w-5 shrink-0 overflow-hidden rounded-sm bg-stone-700 sm:w-6 ${
        orientation === 'white' ? 'flex-col-reverse' : 'flex-col'
      }`}
    >
      <div
        className="w-full bg-stone-100 transition-[height] duration-300 motion-reduce:transition-none"
        style={{ height: `${white}%` }}
      />
      <span
        className={`absolute inset-x-0 text-center font-mono text-[10px] font-semibold ${
          white >= 50 ? 'text-stone-900' : 'text-stone-100'
        } ${white >= 50 === (orientation === 'white') ? 'bottom-1' : 'top-1'}`}
        aria-hidden="true"
      >
        {evaluation ? formatEval(evaluation).replace('+', '') : ''}
      </span>
    </div>
  );
}

// ── Evaluation graph ─────────────────────────────────────────────────────────

const GRAPH_W = 600;
const GRAPH_H = 120;

/**
 * White's win chance across the game (above the middle: White better). A click or tap on a
 * point opens that position. The graph is a picture for screen readers; the key moments list
 * says the same in words (`aria-describedby`).
 */
export function EvalGraph(props: {
  evals: (PositionEval | undefined)[];
  reviews: (MoveReview | undefined)[];
  ply: number;
  onSelect(ply: number): void;
  describedBy: string;
}) {
  const { evals, reviews, ply, onSelect, describedBy } = props;
  const last = Math.max(1, evals.length - 1);
  const x = (index: number) => (index / last) * GRAPH_W;
  const y = (evaluation: PositionEval) => GRAPH_H - (winChance(evaluation) / 100) * GRAPH_H;

  // Only the analysed stretch from the start (results come in order).
  const area = (() => {
    const known: [number, number][] = [];
    for (let i = 0; i < evals.length; i++) {
      const evaluation = evals[i];
      if (!evaluation) break;
      known.push([x(i), y(evaluation)]);
    }
    if (known.length === 0) return '';
    const line = known.map(([px, py]) => `${px.toFixed(1)},${py.toFixed(1)}`).join(' L');
    const end = known[known.length - 1][0].toFixed(1);
    return `M0,${GRAPH_H} L${line} L${end},${GRAPH_H} Z`;
  })();

  const band = GRAPH_W / last;
  return (
    <svg
      viewBox={`0 0 ${GRAPH_W} ${GRAPH_H}`}
      preserveAspectRatio="none"
      role="img"
      aria-label="Evaluation graph: White's winning chances across the game"
      aria-describedby={describedBy}
      className="h-28 w-full touch-manipulation rounded-md bg-stone-700"
    >
      <path d={area} className="fill-stone-200" />
      <line
        x1={0}
        x2={GRAPH_W}
        y1={GRAPH_H / 2}
        y2={GRAPH_H / 2}
        className="stroke-stone-500"
        strokeDasharray="4 4"
        vectorEffect="non-scaling-stroke"
      />
      <line
        x1={x(ply)}
        x2={x(ply)}
        y1={0}
        y2={GRAPH_H}
        className="stroke-amber-400"
        strokeWidth={2}
        vectorEffect="non-scaling-stroke"
      />
      {reviews.map((review) =>
        review && (review.classification === 'mistake' || review.classification === 'blunder') ? (
          <circle
            key={review.ply}
            cx={x(review.ply)}
            cy={y(review.after)}
            r={4}
            fill={CLASSIFICATIONS[review.classification].hex}
            className="stroke-stone-900"
            strokeWidth={2}
            vectorEffect="non-scaling-stroke"
          />
        ) : null,
      )}
      {evals.map((evaluation, index) => (
        <rect
          key={index}
          data-ply={index}
          x={Math.max(0, x(index) - band / 2)}
          y={0}
          width={band}
          height={GRAPH_H}
          fill="transparent"
          className="cursor-pointer"
          onClick={() => onSelect(index)}
        >
          <title>
            {index === 0 ? 'Start' : `Move ${index}`}
            {evaluation ? `: ${formatEval(evaluation)}` : ''}
          </title>
        </rect>
      ))}
    </svg>
  );
}

// ── Move list ────────────────────────────────────────────────────────────────

/** The moves in pairs, each with its classification's symbol; a click opens that position. */
export function AnalysisMoveList(props: {
  reviews: (MoveReview | undefined)[];
  sans: string[];
  ply: number;
  onSelect(ply: number): void;
}) {
  const { reviews, sans, ply, onSelect } = props;
  const rows: number[] = [];
  for (let i = 0; i < sans.length; i += 2) rows.push(i);
  return (
    <ol
      aria-label="Moves with their classifications"
      className="grid max-h-72 grid-cols-[2.5rem_1fr_1fr] gap-x-1 overflow-y-auto rounded-md bg-panel p-2 font-mono text-sm"
    >
      {rows.map((first) => (
        <li key={first} className="contents">
          <span className="py-1 text-ink-subtle">{first / 2 + 1}.</span>
          {[first, first + 1].map((index) =>
            index < sans.length ? (
              <MoveButton
                key={index}
                index={index}
                san={sans[index]}
                review={reviews[index]}
                current={ply === index + 1}
                onSelect={onSelect}
              />
            ) : (
              <span key={index} />
            ),
          )}
        </li>
      ))}
    </ol>
  );
}

function MoveButton(props: {
  index: number;
  san: string;
  review?: MoveReview;
  current: boolean;
  onSelect(ply: number): void;
}) {
  const { index, san, review, current, onSelect } = props;
  const style = review && CLASSIFICATIONS[review.classification];
  const side = index % 2 === 0 ? 'White' : 'Black';
  return (
    <button
      type="button"
      onClick={() => onSelect(index + 1)}
      aria-current={current ? 'step' : undefined}
      aria-label={`Move ${index + 1}: ${side} ${san}${style ? `, ${style.label}` : ''}`}
      className={`flex items-center justify-between rounded px-1.5 py-1 text-left ${
        current ? 'bg-amber-500 font-semibold text-stone-900' : 'text-ink hover:bg-stone-700'
      }`}
    >
      <span>{san}</span>
      {style && (
        <span
          aria-hidden="true"
          className={current ? 'text-stone-900' : style.text}
          title={style.label}
        >
          {style.symbol}
        </span>
      )}
    </button>
  );
}

/** The symbols and their words, once, under the list. */
export function ClassificationLegend() {
  return (
    <ul
      aria-label="Classifications"
      className="flex flex-wrap gap-x-3 gap-y-1 text-xs text-ink-muted"
    >
      {CLASSIFICATION_ORDER.map((name) => (
        <li key={name} className="flex items-center gap-1">
          <span aria-hidden="true" className={`font-mono ${CLASSIFICATIONS[name].text}`}>
            {CLASSIFICATIONS[name].symbol}
          </span>
          {CLASSIFICATIONS[name].label}
        </li>
      ))}
    </ul>
  );
}

// ── Accuracy ─────────────────────────────────────────────────────────────────

export function AccuracyCards(props: {
  white: PlayerSummary;
  black: PlayerSummary;
  names: Record<Color, string>;
}) {
  return (
    <div className="grid grid-cols-2 gap-2">
      {(['white', 'black'] as const).map((side) => {
        const summary = props[side];
        return (
          <section
            key={side}
            aria-label={`${props.names[side]}'s accuracy`}
            className="rounded-md bg-panel px-3 py-2"
          >
            <p className="truncate text-sm text-ink-muted">
              {side === 'white' ? '♔' : '♚'} {props.names[side]}
            </p>
            <p className="text-2xl font-bold tabular-nums">
              {summary.accuracy === null ? '–' : `${summary.accuracy.toFixed(1)}%`}
            </p>
            <dl className="mt-1 grid grid-cols-[auto_1fr] gap-x-2 text-xs">
              {(
                [
                  ['inaccuracy', 'Inaccuracies', summary.inaccuracies],
                  ['mistake', 'Mistakes', summary.mistakes],
                  ['blunder', 'Blunders', summary.blunders],
                ] as const
              ).map(([name, plural, count]) => (
                <div key={name} className="contents">
                  <dt className={CLASSIFICATIONS[name].text}>
                    <span aria-hidden="true" className="font-mono">
                      {CLASSIFICATIONS[name].symbol}{' '}
                    </span>
                    {plural}
                  </dt>
                  <dd className="tabular-nums text-ink">{count}</dd>
                </div>
              ))}
            </dl>
          </section>
        );
      })}
    </div>
  );
}

// ── Key moments ──────────────────────────────────────────────────────────────

export function KeyMoments(props: {
  id: string;
  moments: MoveReview[];
  sans: string[];
  analysing: boolean;
  onSelect(ply: number): void;
}) {
  const { id, moments, sans, analysing, onSelect } = props;
  return (
    <section aria-labelledby={`${id}-title`} className="space-y-2">
      <h2 id={`${id}-title`} className="font-semibold">
        Key moments
      </h2>
      <div id={id}>
        {moments.length === 0 ? (
          <p className="text-sm text-ink-subtle">
            {analysing ? 'None so far.' : 'No big swings: no mistakes or blunders in this game.'}
          </p>
        ) : (
          <ul className="space-y-1">
            {moments.map((moment) => {
              const style = CLASSIFICATIONS[moment.classification];
              const side = moment.move.color === 'white' ? 'White' : 'Black';
              return (
                <li key={moment.ply}>
                  <button
                    type="button"
                    onClick={() => onSelect(moment.ply)}
                    className="flex w-full items-center gap-2 rounded px-2 py-1 text-left text-sm hover:bg-stone-700"
                  >
                    <span aria-hidden="true" className={`w-5 font-mono ${style.text}`}>
                      {style.symbol}
                    </span>
                    <span>
                      Move {moment.ply}, {side} {sans[moment.ply - 1]}: {style.label.toLowerCase()},{' '}
                      {Math.round(moment.loss)}% winning chances lost
                      {moment.bestSan ? ` (best was ${moment.bestSan})` : ''}
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </section>
  );
}

// ── The move shown ───────────────────────────────────────────────────────────

/**
 * What the engine thinks of the move that led here and of the position: announced politely, so
 * stepping through the game reads each move's classification.
 */
export function MoveVerdict(props: {
  ply: number;
  sans: string[];
  review?: MoveReview;
  evaluation?: PositionEval;
  fen: string;
}) {
  const { ply, sans, review, evaluation, fen } = props;
  const style = review && CLASSIFICATIONS[review.classification];
  const line = evaluation?.pv.length ? lineToSan(fen, evaluation.pv, 6) : [];
  return (
    <div aria-live="polite" className="space-y-1 rounded-md bg-panel px-4 py-3 text-sm">
      {ply === 0 ? (
        <p className="font-semibold">Start position</p>
      ) : style ? (
        <p className="font-semibold">
          {ply}. {sans[ply - 1]}{' '}
          <span className={style.text}>
            <span aria-hidden="true" className="font-mono">
              {style.symbol}{' '}
            </span>
            {style.label}
          </span>
          {review.loss >= 0.5 && (
            <span className="font-normal text-ink-muted">
              {' '}
              · {Math.round(review.loss)}% winning chances lost
            </span>
          )}
        </p>
      ) : (
        <p className="font-semibold">
          {ply}. {sans[ply - 1]}{' '}
          <span className="font-normal text-ink-subtle">· not analysed yet</span>
        </p>
      )}
      {review?.bestSan && <p className="text-ink-muted">Best was {review.bestSan}.</p>}
      {evaluation && (
        <p className="text-ink-muted">
          <span className="font-mono text-ink">{formatEval(evaluation)}</span> ·{' '}
          {describeEval(evaluation)}
          {evaluation.depth > 0 && ` (depth ${evaluation.depth})`}
        </p>
      )}
      {line.length > 0 && (
        <p className="text-ink-muted">
          Engine line: <span className="font-mono text-ink">{line.join(' ')}</span>
        </p>
      )}
    </div>
  );
}

// ── Progress ─────────────────────────────────────────────────────────────────

export function AnalysisProgress(props: {
  status: 'opening' | 'running' | 'paused' | 'stopped' | 'done' | 'unavailable';
  done: number;
  /** The position being analysed (n = after move n). */
  analysing: number;
  total: number;
  pauseReason?: 'hidden' | 'battery' | null;
  budgetText: string;
  canGoDeeper: boolean;
  onStop(): void;
  onResume(): void;
  onDeeper(): void;
}) {
  const { status, done, analysing, total, pauseReason, budgetText, canGoDeeper } = props;
  const moves = total - 1;
  // Position n is the one after move n: "Analysing move 23 of 61" (the start counts as move 1).
  const current = Math.min(Math.max(analysing, 1), moves);
  if (status === 'opening') return <p className="text-sm text-ink-subtle">Opening the analysis…</p>;
  if (status === 'done') {
    return (
      <div className="flex flex-wrap items-center gap-3">
        <p className="text-sm text-ink-muted">Analysed: {budgetText}.</p>
        {canGoDeeper && (
          <Button size="sm" onClick={props.onDeeper}>
            Re-analyse deeper
          </Button>
        )}
      </div>
    );
  }
  const label =
    status === 'running'
      ? `Analysing move ${current} of ${moves}`
      : status === 'paused'
        ? pauseReason === 'battery'
          ? 'Paused: the battery is low'
          : 'Paused while the page is hidden'
        : status === 'stopped'
          ? `Stopped: ${done} of ${total} positions analysed`
          : '';
  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between gap-3">
        <p className="text-sm" role="status">
          {label}
        </p>
        {status === 'stopped' ? (
          <Button size="sm" onClick={props.onResume}>
            Continue
          </Button>
        ) : (
          <Button size="sm" onClick={props.onStop}>
            Stop
          </Button>
        )}
      </div>
      <progress
        aria-label="Analysis progress"
        max={total}
        value={done}
        className="h-2 w-full overflow-hidden rounded-full [&::-moz-progress-bar]:bg-accent [&::-webkit-progress-bar]:bg-stone-700 [&::-webkit-progress-value]:bg-accent"
      />
    </div>
  );
}
