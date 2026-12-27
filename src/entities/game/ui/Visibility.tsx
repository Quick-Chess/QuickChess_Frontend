/**
 * Public and private games (Quick-Chess/QuickChess_Backend#201): the choice when creating a game
 * (the lobby and the bot setup), the badge that says which a game is, and how many watch it.
 */
import { useId } from 'react';
import { Badge, Button } from '../../../shared/ui/index.ts';
import type { Visibility } from '../model/game.ts';

const OPTIONS: { value: Visibility; label: string }[] = [
  { value: 'private', label: 'Private' },
  { value: 'public', label: 'Public' },
];

/** Private (the default) or Public, with the one line that says what it means. */
export function VisibilityChoice(props: {
  value: Visibility;
  onChange(value: Visibility): void;
  disabled?: boolean;
}) {
  const helpId = useId();
  return (
    <fieldset className="space-y-2" aria-describedby={helpId} disabled={props.disabled}>
      <legend className="text-sm text-ink-muted">Who can watch</legend>
      <div className="grid grid-cols-2 gap-2">
        {OPTIONS.map((option) => (
          <Button
            key={option.value}
            variant="option"
            aria-pressed={props.value === option.value}
            onClick={() => props.onChange(option.value)}
          >
            {option.label}
          </Button>
        ))}
      </div>
      <p id={helpId} className="text-xs text-ink-muted">
        {props.value === 'public'
          ? 'Anyone signed in with the link can watch live. This can’t be changed later.'
          : 'Only the two players can see this game. This can’t be changed later.'}
      </p>
    </fieldset>
  );
}

/** "Public" or "Private", as text (never colour alone). */
export function VisibilityBadge({ visibility }: { visibility: Visibility }) {
  return (
    <Badge tone={visibility === 'public' ? 'accent' : 'neutral'}>
      {visibility === 'public' ? 'Public' : 'Private'}
    </Badge>
  );
}

/**
 * A finished game's visibility, saying who sees it (#182): "Public · on both players' profiles"
 * or "Private · only you two can see it" (a game against the computer: "only you"). It can't be
 * changed: it was chosen when the game was created.
 */
export function SavedVisibility(props: { visibility: Visibility; vsComputer?: boolean }) {
  const pub = props.visibility === 'public';
  const note = pub
    ? props.vsComputer
      ? 'on your profile'
      : 'on both players’ profiles'
    : props.vsComputer
      ? 'only you can see it'
      : 'only you two can see it';
  return (
    <Badge tone={pub ? 'accent' : 'neutral'} className="font-normal">
      <span className="font-semibold">{pub ? 'Public' : 'Private'}</span> · {note}
    </Badge>
  );
}

/**
 * How many watch the game: "3 watching". Nothing while nobody does. Shown, not announced: it
 * can change often.
 */
export function WatchingCount({ count }: { count: number }) {
  if (count <= 0) return null;
  return (
    <Badge className="font-normal tabular-nums">
      <span aria-hidden="true">👁 </span>
      {count} watching
    </Badge>
  );
}
