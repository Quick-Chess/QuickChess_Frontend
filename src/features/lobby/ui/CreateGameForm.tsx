/**
 * "New game": choose a color (White / Random / Black) and who can watch (Private / Public,
 * backend #201), then Create game → /game/<new ID>.
 * Used in the lobby.
 */
import { useState } from 'react';
import { useNavigate } from 'react-router';
import {
  gamesApi,
  VisibilityChoice,
  type ColorChoice,
  type Visibility,
} from '../../../entities/game/index.ts';
import { signOutReasonOf, type SignOutReason } from '../../auth/index.ts';
import { isSessionRejected } from '../../../shared/api/index.ts';
import { toUserMessage } from '../../../shared/lib/errors.ts';
import { Alert, Button, Card } from '../../../shared/ui/index.ts';

const COLOR_OPTIONS: { value: ColorChoice; label: string; piece: string }[] = [
  { value: 'white', label: 'White', piece: '♔' },
  { value: 'random', label: 'Random', piece: '?' },
  { value: 'black', label: 'Black', piece: '♚' },
];

export function CreateGameForm(props: {
  /** The session was rejected (expired login). */
  onAuthFailed(reason?: SignOutReason): void;
}) {
  const { onAuthFailed } = props;
  const navigate = useNavigate();
  const [color, setColor] = useState<ColorChoice>('random');
  // Private unless chosen each time: never remembered, so nobody makes a game public by habit.
  const [visibility, setVisibility] = useState<Visibility>('private');
  const [creating, setCreating] = useState(false);
  const [error, setError] = useState<string>();

  async function onCreate() {
    setCreating(true);
    setError(undefined);
    try {
      const game = await gamesApi.create(color, visibility);
      navigate(`/game/${game.gameId}`);
    } catch (caught) {
      setCreating(false);
      if (isSessionRejected(caught)) onAuthFailed(signOutReasonOf(caught));
      else setError(toUserMessage(caught));
    }
  }

  return (
    <Card title="New game">
      <fieldset className="space-y-2">
        <legend className="text-sm text-ink-muted">Play as</legend>
        <div className="grid grid-cols-3 gap-2">
          {COLOR_OPTIONS.map((option) => (
            <Button
              key={option.value}
              variant="option"
              aria-pressed={color === option.value}
              onClick={() => setColor(option.value)}
              className="flex-col gap-1 py-3"
            >
              <span className="block text-2xl leading-none">{option.piece}</span>
              <span className="block text-sm">{option.label}</span>
            </Button>
          ))}
        </div>
      </fieldset>
      <VisibilityChoice value={visibility} onChange={setVisibility} />
      <Alert tone="error">{error}</Alert>
      <Button variant="primary" fullWidth busy={creating} onClick={() => void onCreate()}>
        {creating ? 'Creating…' : 'Create game'}
      </Button>
      <p className="text-xs text-stone-400">
        You get a game ID and a link to send to your opponent.
      </p>
    </Card>
  );
}
