/**
 * The lobby: create a game (choosing a color) or join one by its ID (or a pasted game link).
 * Both lead to /game/<ID>. Below: your games in progress. Finished games and the win/loss
 * record are on Past games (header link).
 */
import { useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router';
import { CreateGameForm } from './CreateGameForm.tsx';
import { displayName, useSession, signOutReasonOf } from '../../auth/index.ts';
import { CurrentGames } from './CurrentGames.tsx';
import { GetTheAppBanner } from '../../download/index.ts';
import { extractGameId, gamesApi } from '../../../entities/game/index.ts';
import { isSessionRejected } from '../../../shared/api/index.ts';
import { toUserMessage } from '../../../shared/lib/errors.ts';
import { Alert, Button, Card, Field, PageHeader } from '../../../shared/ui/index.ts';

export default function LobbyPage() {
  const { session, logout } = useSession();
  const navigate = useNavigate();

  const [joinInput, setJoinInput] = useState('');
  const [joining, setJoining] = useState(false);
  const [joinError, setJoinError] = useState<string>();

  /** A rejected session (expired login): log in again. */
  function handleError(error: unknown, show: (message: string) => void) {
    if (isSessionRejected(error)) {
      logout(signOutReasonOf(error)); // RequireSession then shows the login screen
      return;
    }
    show(toUserMessage(error));
  }

  async function onJoin(event: FormEvent) {
    event.preventDefault();
    setJoinError(undefined);

    const gameId = extractGameId(joinInput);
    if (!gameId) {
      setJoinError('Enter an 8-character game ID, or paste the game link.');
      return;
    }

    setJoining(true);
    try {
      await gamesApi.join(gameId); // check now, so errors show here in the lobby
      navigate(`/game/${gameId}`);
    } catch (error) {
      handleError(error, setJoinError);
      setJoining(false);
    }
  }

  return (
    <section className="space-y-8">
      <PageHeader
        title="Lobby"
        description={
          <>
            Playing as <span className="font-semibold text-ink">{displayName(session)}</span>. Games
            are 10 minutes per player.
          </>
        }
      />

      <GetTheAppBanner />

      <div className="grid gap-6 md:grid-cols-2">
        <CreateGameForm onAuthFailed={logout} />

        {/* ── Join ───────────────────────────────────────────────────────── */}
        <Card as="form" title="Join a game" onSubmit={onJoin} noValidate>
          <Field
            id="gameId"
            label="Game ID or link"
            value={joinInput}
            onChange={(e) => setJoinInput(e.target.value)}
            placeholder="e.g. k7Fq2xPa"
            autoComplete="off"
            spellCheck={false}
            className="font-mono"
          />
          <Alert tone="error">{joinError}</Alert>
          <Button type="submit" variant="primary" fullWidth busy={joining}>
            {joining ? 'Joining…' : 'Join game'}
          </Button>
        </Card>
      </div>

      <CurrentGames />
    </section>
  );
}
