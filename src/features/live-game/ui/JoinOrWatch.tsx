/**
 * A public game waiting for an opponent, opened by someone who isn't in it
 * (Quick-Chess/QuickChess_Backend#201): who created it, the colour you'd play, the time control,
 * and two choices, Join as player or Watch. A private game is joined at once instead
 * (GamePage.tsx), as before.
 */
import {
  timeControlText,
  VisibilityBadge,
  type Color,
  type GamePreview,
} from '../../../entities/game/index.ts';
import { Alert, Button, Card } from '../../../shared/ui/index.ts';

const colorName = (color: Color) => (color === 'white' ? 'White' : 'Black');

export function JoinOrWatch(props: {
  preview: GamePreview;
  joining: boolean;
  /** Why the last join failed; or a notice such as "Someone just took the seat". */
  message?: string;
  onJoin(): void;
  onWatch(): void;
}) {
  const { preview } = props;
  const yourColor: Color = preview.creatorColor === 'white' ? 'black' : 'white';
  return (
    <section className="mx-auto max-w-md space-y-4">
      <h1 className="text-2xl font-semibold">
        Game <span className="font-mono">{preview.gameId}</span>
      </h1>
      <Card title="Join or watch">
        <p>
          <span className="font-medium">{preview.creator.name}</span> is waiting for an opponent.
        </p>
        <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-sm">
          <dt className="text-ink-muted">You would play</dt>
          <dd>{colorName(yourColor)}</dd>
          <dt className="text-ink-muted">Time</dt>
          <dd>{timeControlText(preview.timeControl)}</dd>
          <dt className="text-ink-muted">Game</dt>
          <dd>
            <VisibilityBadge visibility={preview.visibility} />
          </dd>
        </dl>
        <Alert tone="warning">{props.message}</Alert>
        <div className="flex flex-wrap gap-2">
          {preview.canJoin && (
            <Button variant="primary" busy={props.joining} onClick={props.onJoin}>
              {props.joining ? 'Joining…' : 'Join as player'}
            </Button>
          )}
          {preview.canWatch && (
            <Button disabled={props.joining} onClick={props.onWatch}>
              Watch
            </Button>
          )}
        </div>
      </Card>
    </section>
  );
}
