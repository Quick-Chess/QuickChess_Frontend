/**
 * A game waiting for an opponent, opened by someone who isn't in it
 * (Quick-Chess/QuickChess_Backend#201, #222): who created it, the colour you'd play, the time
 * control: Join as player, or back to the lobby. No Watch here (#204): watching a waiting game is
 * the Spectate list's path. Opening the link seats nobody: the join is sent on the game's
 * connection (GameSession.tsx).
 */
import { Link } from 'react-router';
import {
  timeControlText,
  VisibilityBadge,
  type Color,
  type GamePreview,
} from '../../../entities/game/index.ts';
import { Alert, Button, buttonClassName, Card } from '../../../shared/ui/index.ts';

const colorName = (color: Color) => (color === 'white' ? 'White' : 'Black');

export function JoinOrWatch(props: {
  preview: GamePreview;
  /** A notice, if any. */
  message?: string;
  onJoin(): void;
}) {
  const { preview } = props;
  const yourColor: Color = preview.creatorColor === 'white' ? 'black' : 'white';
  return (
    <section className="mx-auto max-w-md space-y-4">
      <h1 className="text-2xl font-semibold">
        Game <span className="font-mono">{preview.gameId}</span>
      </h1>
      <Card title="Join this game?">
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
            <Button variant="primary" onClick={props.onJoin}>
              Join as player
            </Button>
          )}
          <Link to="/lobby" className={buttonClassName()}>
            Back to lobby
          </Link>
        </div>
      </Card>
    </section>
  );
}
