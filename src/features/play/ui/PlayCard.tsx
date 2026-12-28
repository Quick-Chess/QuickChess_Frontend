/**
 * The lobby's Play card (Quick-Chess/QuickChess_Backend#242): one button, paired with whoever else
 * is looking for a game (10 minutes each, colour drawn at random). Play games can always be
 * watched live and replayed, so the card says so before you press it.
 */
import { GameInProgressDialog } from '../../../entities/game/index.ts';
import { Alert, Button, Card } from '../../../shared/ui/index.ts';
import { usePlay } from '../model/usePlay.ts';

export function PlayCard() {
  const { play, starting, error, yourGame, closeYourGame } = usePlay();
  return (
    <Card title="Play">
      <p className="text-sm text-ink-muted">
        Get paired with the next player who is looking for a game.
      </p>
      <Alert tone="error">{error}</Alert>
      <GameInProgressDialog game={yourGame} onClose={closeYourGame} />
      <Button variant="primary" fullWidth busy={starting} onClick={play}>
        {starting ? 'Finding a game…' : 'Play'}
      </Button>
      <p className="text-xs text-stone-400">
        Play games can be watched live and replayed by anyone.
      </p>
    </Card>
  );
}
