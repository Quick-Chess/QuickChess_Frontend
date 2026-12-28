/**
 * Public and private games (Quick-Chess/QuickChess_Backend#201), worded **Spectators On/Off**
 * (#204): the switch when creating a game (the lobby and the bot setup), the badge that says which
 * a game is, and how many watch it.
 */
import { useId } from 'react';
import { Badge, Switch } from '../../../shared/ui/index.ts';
import type { Visibility } from '../model/game.ts';

/**
 * The Spectators switch (lobby redesign, #204): On (`public`) or Off (`private`), with the line
 * that says what it means. The forms start it On.
 */
export function VisibilityChoice(props: {
  value: Visibility;
  onChange(value: Visibility): void;
  disabled?: boolean;
}) {
  const helpId = useId();
  const on = props.value === 'public';
  return (
    <div className="space-y-1">
      <Switch
        checked={on}
        onChange={(checked) => props.onChange(checked ? 'public' : 'private')}
        disabled={props.disabled}
        aria-describedby={helpId}
      >
        Spectators{' '}
        <span aria-hidden="true" className="font-semibold">
          {on ? 'On' : 'Off'}
        </span>
      </Switch>
      <p id={helpId} className="text-xs text-ink-muted">
        {on
          ? 'Anyone signed in can watch it live, and replay it afterwards. This can’t be changed later.'
          : 'Only the players can see this game. This can’t be changed later.'}
      </p>
    </div>
  );
}

/** "Spectators On" or "Spectators Off", as text (never colour alone). */
export function VisibilityBadge({ visibility }: { visibility: Visibility }) {
  return (
    <Badge tone={visibility === 'public' ? 'accent' : 'neutral'}>
      {visibility === 'public' ? 'Spectators On' : 'Spectators Off'}
    </Badge>
  );
}

/**
 * A finished game's visibility, saying who sees it (#182, wording #204): "Spectators On · on both
 * players' profiles" or "Spectators Off · only you two can see it" (a game against the computer: "only you"). It can't be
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
      <span className="font-semibold">{pub ? 'Spectators On' : 'Spectators Off'}</span> · {note}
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
