/**
 * The lobby's "Play vs computer" card (#59). Shown only when the server says bot games are on
 * (`GET /bots` enabled): a quiet placeholder while that is asked, nothing if it fails. With a
 * bot game in progress the card offers Continue instead (one at a time).
 */
import { Link } from 'react-router';
import { buttonClassName, Card } from '../../../shared/ui/index.ts';
import { useActiveBotGame, useBotCatalog } from '../api/botQueries.ts';

export function PlayComputerCard() {
  const catalog = useBotCatalog();
  const activeGameId = useActiveBotGame();

  if (catalog.isPending) {
    return (
      <Card title="Play vs computer" aria-busy="true">
        <p className="text-sm text-ink-subtle">Checking whether the computer is available…</p>
      </Card>
    );
  }
  if (!catalog.data?.enabled) return null;

  const engine = catalog.data.engine?.name;
  return (
    <Card title="Play vs computer">
      {activeGameId ? (
        <>
          <p className="text-sm text-ink-muted">
            You have a game against the computer in progress.
          </p>
          <Link
            to={`/game/${activeGameId}`}
            className={buttonClassName({ variant: 'primary', fullWidth: true })}
          >
            Continue
          </Link>
        </>
      ) : (
        <>
          <p className="text-sm text-ink-muted">
            No opponent online? Play {engine ?? 'the computer'} at the strength you choose.
          </p>
          <Link
            to="/play/computer"
            className={buttonClassName({ variant: 'primary', fullWidth: true })}
          >
            Choose a level
          </Link>
        </>
      )}
    </Card>
  );
}
