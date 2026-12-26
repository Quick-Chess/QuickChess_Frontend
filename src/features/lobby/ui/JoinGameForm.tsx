/**
 * "Join a game": by its ID or a pasted game link. It joins over HTTP here, so problems (no such
 * game, the game is full) show in the lobby, then opens the game page with that answer, which
 * doesn't join again (entities/game joinedGame.ts, GitHub issue #49).
 */
import { useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router';
import {
  extractGameId,
  gameInProgress,
  type GameInProgress,
  GameInProgressDialog,
  gamesApi,
  joinedGameState,
} from '../../../entities/game/index.ts';
import { signOutReasonOf, type SignOutReason } from '../../auth/index.ts';
import { isSessionRejected } from '../../../shared/api/index.ts';
import { toUserMessage } from '../../../shared/lib/errors.ts';
import { Alert, Button, Card, Field } from '../../../shared/ui/index.ts';

export function JoinGameForm(props: { onAuthFailed(reason?: SignOutReason): void }) {
  const { onAuthFailed } = props;
  const navigate = useNavigate();
  const [input, setInput] = useState('');
  const [joining, setJoining] = useState(false);
  const [error, setError] = useState<string>();
  // You already have a game (409 GAME_IN_PROGRESS, backend #175): the popup leads to it (#163).
  const [yourGame, setYourGame] = useState<GameInProgress>();

  async function onJoin(event: FormEvent) {
    event.preventDefault();
    setError(undefined);

    const gameId = extractGameId(input);
    if (!gameId) {
      setError('Enter an 8-character game ID, or paste the game link.');
      return;
    }

    setJoining(true);
    try {
      const game = await gamesApi.join(gameId);
      navigate(`/game/${gameId}`, { state: joinedGameState(gameId, game) });
    } catch (caught) {
      setJoining(false);
      // A rejected session (expired login): log in again. RequireSession shows the login screen.
      if (isSessionRejected(caught)) onAuthFailed(signOutReasonOf(caught));
      else if (gameInProgress(caught)) setYourGame(gameInProgress(caught));
      else setError(toUserMessage(caught));
    }
  }

  return (
    <Card as="form" title="Join a game" onSubmit={onJoin} noValidate>
      <Field
        id="gameId"
        label="Game ID or link"
        value={input}
        onChange={(e) => setInput(e.target.value)}
        placeholder="e.g. k7Fq2xPa"
        autoComplete="off"
        spellCheck={false}
        className="font-mono"
      />
      <Alert tone="error">{error}</Alert>
      <GameInProgressDialog game={yourGame} onClose={() => setYourGame(undefined)} />
      <Button type="submit" variant="primary" fullWidth busy={joining}>
        {joining ? 'Joining…' : 'Join game'}
      </Button>
    </Card>
  );
}
