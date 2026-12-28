/**
 * "Cancel game" / "Cancel search" on a game waiting for an opponent (frontend #202): your private
 * game nobody has joined yet, or your Play search (Quick-Chess/QuickChess_Backend#242). Shown only
 * while connected: the page is in the game and its state is current.
 *
 * DELETE /games/:id: the server removes the game and closes its connection (4000); `onCancelled`
 * then takes you to the lobby. Already gone (404): the same. Someone joined meanwhile
 * (GAME_NOT_WAITING): nothing to do, the game starts on this page.
 */
import { useState } from 'react';
import { gamesApi } from '../../../entities/game/index.ts';
import { ApiError } from '../../../shared/api/index.ts';
import { Alert, Button } from '../../../shared/ui/index.ts';

export function CancelWaitingGame(props: { gameId: string; label: string; onCancelled(): void }) {
  const { gameId, label, onCancelled } = props;
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string>();

  async function cancel() {
    setBusy(true);
    setProblem(undefined);
    try {
      await gamesApi.cancel(gameId);
      onCancelled();
    } catch (error) {
      const code = error instanceof ApiError ? error.code : undefined;
      if (code === 'GAME_NOT_FOUND') onCancelled();
      else if (code !== 'GAME_NOT_WAITING') {
        setProblem('Could not cancel. Check your connection and try again.');
      }
      setBusy(false);
    }
  }

  return (
    <div className="space-y-2">
      <Alert tone="error">{problem}</Alert>
      <Button variant="secondary" busy={busy} onClick={() => void cancel()}>
        {busy ? 'Cancelling…' : label}
      </Button>
    </div>
  );
}
