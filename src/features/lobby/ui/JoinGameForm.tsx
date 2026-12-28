/**
 * "Join a game": by its ID or a pasted game link. It opens the game page, which asks first
 * ("Join this game?") and joins on the game's connection (Quick-Chess/QuickChess_Backend#222:
 * there is no HTTP join). Problems (no such game, a private game being played, a game of your
 * own) show there.
 */
import { useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router';
import { extractGameId } from '../../../entities/game/index.ts';
import { Alert, Button, Card, Field } from '../../../shared/ui/index.ts';

export function JoinGameForm() {
  const navigate = useNavigate();
  const [input, setInput] = useState('');
  const [error, setError] = useState<string>();

  function onJoin(event: FormEvent) {
    event.preventDefault();
    setError(undefined);

    const gameId = extractGameId(input);
    if (!gameId) {
      setError('Enter an 8-character game ID, or paste the game link.');
      return;
    }
    navigate(`/game/${gameId}`);
  }

  return (
    <Card as="form" title="Have a code?" onSubmit={onJoin} noValidate>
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
      <Button type="submit" variant="primary" fullWidth>
        Join game
      </Button>
    </Card>
  );
}
