/**
 * /past-games/:gameId/analysis (GitHub issue #130): a finished game analysed on the player's
 * device. Opened by "Analyse" on a past game's replay and on a bot game's result panel. Loaded
 * lazily (routes.tsx), like the engine it uses.
 *
 * Mobile first: the board with its evaluation bar, the verdict on the move shown, the progress,
 * the graph, the move list; on wide screens the panel goes to the right. ← → Home End step
 * through the moves (useReplay), as on the replay.
 *
 * Nothing is sent to the server: the game comes from GET /me/past-games/:id (the replay's query,
 * shared), and the analysis stays on the device.
 */
import { useQuery } from '@tanstack/react-query';
import { useId, useMemo } from 'react';
import { Link, useParams } from 'react-router';
import {
  GameBoard,
  gameKeys,
  gamesApi,
  pastGameLink,
  useReplay,
  type Color,
  type PastGame,
} from '../../../entities/game/index.ts';
import { ApiError, shouldRetry } from '../../../shared/api/index.ts';
import { Alert, Button, buttonClassName } from '../../../shared/ui/index.ts';
import { keyMoments, reviewMoves, summarise } from '../lib/review.ts';
import { useGameAnalysis } from '../model/useGameAnalysis.ts';
import { DEEP_BUDGET } from '../model/gameBudget.ts';
import { AnalysisUnavailable } from './AnalysisUnavailable.tsx';
import {
  AccuracyCards,
  AnalysisMoveList,
  AnalysisProgress,
  ClassificationLegend,
  EvalBar,
  EvalGraph,
  KeyMoments,
  MoveVerdict,
} from './AnalysisParts.tsx';

export default function AnalysisRoute() {
  const { gameId = '' } = useParams();
  return <AnalysisPage key={gameId} gameId={gameId} />;
}

function isNotFound(error: unknown): boolean {
  return error instanceof ApiError && error.status === 404;
}

function AnalysisPage({ gameId }: { gameId: string }) {
  const saved = useQuery({
    queryKey: gameKeys.past(gameId),
    queryFn: () => gamesApi.pastGame(gameId),
    staleTime: Infinity,
    // From a result panel the game may not be saved yet (the backend saves it in the background):
    // a 404 is asked again twice, a second apart. Other errors follow the app's rule.
    retry: (failures, error) => (isNotFound(error) ? failures < 2 : shouldRetry(failures, error)),
    retryDelay: (failures, error) =>
      isNotFound(error) ? 1_000 : Math.min(1_000 * 2 ** failures, 30_000),
  });

  if (saved.isPending) return <p className="text-ink-subtle">Opening game…</p>;
  if (saved.isError) {
    return (
      <section className="space-y-4">
        <h1 className="text-2xl font-semibold">Analysis</h1>
        <Alert tone="error" small={false}>
          {isNotFound(saved.error)
            ? 'Game not found. Try refreshing the page.'
            : 'Could not load the game. Please try again.'}
        </Alert>
      </section>
    );
  }
  if (saved.data.moves.length === 0) {
    return (
      <section className="space-y-4">
        <h1 className="text-2xl font-semibold">Analysis</h1>
        <Alert announce={false}>
          No moves were played in this game, so there is nothing to analyse.
        </Alert>
        <BackLink gameId={gameId} />
      </section>
    );
  }
  return <AnalysisView game={saved.data} />;
}

function BackLink({ gameId }: { gameId: string }) {
  return (
    <Link to={pastGameLink(gameId)} className={buttonClassName({ size: 'sm' })}>
      ← Back to the game
    </Link>
  );
}

function AnalysisView({ game }: { game: PastGame }) {
  const analysis = useGameAnalysis(game);
  const { ply, lastPly, go, fen, lastMove } = useReplay(game.moves, game.finalFen);
  const momentsId = useId();

  const sans = useMemo(() => game.moves.map((move) => move.san), [game.moves]);
  const reviews = useMemo(
    () => reviewMoves(game.moves, analysis.positions, analysis.evals),
    [game.moves, analysis.positions, analysis.evals],
  );
  const white = summarise(reviews, 'white');
  const black = summarise(reviews, 'black');
  const moments = keyMoments(reviews);

  const orientation: Color = game.yourColor;
  const evaluation = analysis.evals[ply];
  const best = evaluation?.best;
  const names: Record<Color, string> = {
    white: game.bot?.color === 'white' ? game.bot.name : game.white.name,
    black: game.bot?.color === 'black' ? game.bot.name : game.black.name,
  };

  const { budget } = analysis;
  const budgetText = `depth ${budget.depth} or ${budget.movetimeMs / 1000} s per move${
    analysis.fromCache ? ', saved on this device' : ''
  }`;

  if (analysis.status === 'unavailable' && analysis.done === 0) {
    return (
      <section className="space-y-4">
        <h1 className="text-2xl font-semibold">Analysis</h1>
        <AnalysisUnavailable />
        <BackLink gameId={game.gameId} />
      </section>
    );
  }

  return (
    <section className="grid gap-6 md:grid-cols-[minmax(0,560px)_minmax(0,1fr)]">
      <div className="space-y-3">
        <div className="flex items-center justify-between gap-2">
          <h1 className="text-xl font-semibold">Analysis</h1>
          <BackLink gameId={game.gameId} />
        </div>
        <div className="flex gap-2">
          <EvalBar evaluation={evaluation} orientation={orientation} />
          <div className="min-w-0 flex-1">
            <GameBoard
              fen={fen}
              orientation={orientation}
              canMoveAs={null}
              lastMove={lastMove}
              hint={best ? { from: best.slice(0, 2), to: best.slice(2, 4) } : undefined}
              onMove={() => {}}
            />
          </div>
        </div>
        <MoveVerdict
          ply={ply}
          sans={sans}
          review={reviews[ply - 1]}
          evaluation={evaluation}
          fen={fen}
        />
        <StepButtons ply={ply} lastPly={lastPly} onSelect={go} />
      </div>

      <div className="space-y-4">
        <AnalysisProgress
          status={analysis.status}
          done={analysis.done}
          analysing={analysis.analysing}
          total={analysis.positions.length}
          pauseReason={analysis.status === 'paused' ? analysis.pauseReason : null}
          budgetText={budgetText}
          canGoDeeper={analysis.engineReady && budget.name !== DEEP_BUDGET.name}
          onStop={analysis.stop}
          onResume={analysis.resume}
          onDeeper={analysis.analyseDeeper}
        />
        {analysis.status === 'unavailable' && <AnalysisUnavailable />}
        <EvalGraph
          evals={analysis.evals}
          reviews={reviews}
          ply={ply}
          onSelect={go}
          describedBy={momentsId}
        />
        <AccuracyCards white={white} black={black} names={names} />
        <KeyMoments
          id={momentsId}
          moments={moments}
          sans={sans}
          analysing={analysis.status !== 'done'}
          onSelect={go}
        />
        <AnalysisMoveList reviews={reviews} sans={sans} ply={ply} onSelect={go} />
        <ClassificationLegend />
        <details className="rounded-md bg-panel px-4 py-3 text-sm text-ink-muted">
          <summary className="cursor-pointer font-semibold text-ink">
            How accuracy is calculated
          </summary>
          <div className="mt-2 space-y-2">
            <p>
              For every position the engine works out each side's chance of winning. A move's
              accuracy comes from how much of that chance it gave away: a move that loses nothing is
              100%, one that gives away 10 points is about 64%. Your accuracy is the average over
              your moves.
            </p>
            <p>
              Under 2 points lost is Excellent, under 5 Good, under 10 an Inaccuracy, under 20 a
              Mistake, and more a Blunder. Best is the engine's own choice. Book marks opening moves
              (the first five each) that the engine rates among its top three; there is no opening
              database.
            </p>
          </div>
        </details>
        <p className="text-xs text-ink-subtle">
          Analysis by Stockfish on your device. Nothing about it is sent to the server.
        </p>
      </div>
    </section>
  );
}

function StepButtons(props: { ply: number; lastPly: number; onSelect(ply: number): void }) {
  const { ply, lastPly, onSelect } = props;
  const steps = [
    { label: 'First position', symbol: '⏮', to: 0, disabled: ply === 0 },
    { label: 'Previous move', symbol: '◀', to: ply - 1, disabled: ply === 0 },
    { label: 'Next move', symbol: '▶', to: ply + 1, disabled: ply === lastPly },
    { label: 'Last position', symbol: '⏭', to: lastPly, disabled: ply === lastPly },
  ];
  return (
    <div className="flex items-center gap-2">
      {steps.map((step) => (
        <Button
          key={step.label}
          size="sm"
          aria-label={step.label}
          title={step.label}
          disabled={step.disabled}
          onClick={() => onSelect(step.to)}
          className="text-base"
        >
          {step.symbol}
        </Button>
      ))}
      <span className="ml-2 text-sm text-ink-subtle">
        {ply === 0 ? 'Start' : `Move ${ply} of ${lastPly}`}
      </span>
    </div>
  );
}
