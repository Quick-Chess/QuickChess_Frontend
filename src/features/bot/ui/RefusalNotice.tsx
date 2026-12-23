/** What a refused bot game start says (useStartBotGame): the setup and Play again show it. */
import { Link } from 'react-router';
import { Alert } from '../../../shared/ui/index.ts';
import type { Refusal } from '../model/useStartBotGame.ts';

export function RefusalNotice(props: { refusal: Refusal | undefined; busySecondsLeft: number }) {
  const { refusal, busySecondsLeft } = props;
  if (!refusal) return null;
  if (refusal.kind === 'busy') {
    return (
      <Alert tone="warning">
        The computer is busy with other games.{' '}
        {busySecondsLeft > 0 ? `Try again in ${busySecondsLeft} s.` : 'You can try again now.'}
      </Alert>
    );
  }
  if (refusal.kind === 'in-progress') {
    return (
      <Alert tone="warning">
        {refusal.message}{' '}
        {refusal.gameId && (
          <Link to={`/game/${refusal.gameId}`} className="text-accent-strong underline">
            Continue that game
          </Link>
        )}
      </Alert>
    );
  }
  return <Alert tone="error">{refusal.message}</Alert>;
}
