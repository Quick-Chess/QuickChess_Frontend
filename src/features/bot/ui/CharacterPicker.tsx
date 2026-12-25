/**
 * The character picker (GitHub issue #127; backend #141): the bot setup's opponents, one card each
 * with its face, name, level and ≈Elo, style and tagline; "About" opens a sheet with the bio.
 * It replaces the plain level cards when the catalogue has characters (an older server has none:
 * BotSetupPage shows the level cards then).
 *
 * A radio group: arrow keys move between characters, and each radio's name is read as
 * "Vera, Level 5, about 1650 Elo" with the tagline as its description. The last card, Custom,
 * switches to the exact strength of the Advanced panel (which then opens).
 */
import { useId, useState } from 'react';
import { BotAvatar, type BotCharacter } from '../../../entities/game/index.ts';
import { Badge, Button, Dialog, cx } from '../../../shared/ui/index.ts';

export function CharacterPicker(props: {
  characters: BotCharacter[];
  /** The chosen level; null while the custom strength is on. */
  level: number | null;
  onChooseLevel(level: number): void;
  /** Absent when the server offers no custom strength: no Custom card then. */
  onChooseCustom?: () => void;
}) {
  const { characters, level, onChooseLevel, onChooseCustom } = props;
  const [about, setAbout] = useState<BotCharacter | null>(null);
  const shown = characters.filter((c) => c.level !== null || onChooseCustom);
  return (
    <fieldset className="space-y-2">
      <legend className="mb-2 font-semibold">Opponent</legend>
      <div className="grid gap-2 sm:grid-cols-2">
        {shown.map((character, index) => {
          const custom = character.level === null;
          return (
            <CharacterCard
              key={character.id}
              character={character}
              index={index}
              checked={custom ? level === null : level === character.level}
              onChoose={() =>
                character.level === null ? onChooseCustom?.() : onChooseLevel(character.level)
              }
              onAbout={() => setAbout(character)}
            />
          );
        })}
      </div>
      <Dialog
        open={about !== null}
        title={about ? about.name : ''}
        description={about ? strengthText(about) : undefined}
        onClose={() => setAbout(null)}
      >
        {about && (
          <div className="space-y-3 text-center">
            <BotAvatar avatarKey={about.avatarKey} size={160} className="mx-auto" />
            <Badge>{styleName(about.style)}</Badge>
            <p className="font-medium">{about.tagline}</p>
            <p className="text-sm text-ink-muted">{about.bio}</p>
            <Button onClick={() => setAbout(null)} fullWidth>
              Close
            </Button>
          </div>
        )}
      </Dialog>
    </fieldset>
  );
}

function CharacterCard(props: {
  character: BotCharacter;
  index: number;
  checked: boolean;
  onChoose(): void;
  onAbout(): void;
}) {
  const { character, index, checked, onChoose, onAbout } = props;
  const taglineId = useId();
  return (
    <div
      // A short staggered entrance; none for reduced motion.
      style={{ animationDelay: `${index * 40}ms` }}
      className={cx(
        'relative flex items-start gap-3 rounded-control border px-3 py-2',
        'motion-safe:animate-[character-in_240ms_ease-out_both]',
        'has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-accent',
        checked ? 'border-accent bg-accent/10' : 'border-line hover:border-ink-subtle',
      )}
    >
      <label className="flex min-w-0 flex-1 cursor-pointer items-start gap-3">
        <input
          type="radio"
          name="character"
          value={character.id}
          checked={checked}
          onChange={onChoose}
          aria-label={`${character.name}, ${strengthSpoken(character)}`}
          aria-describedby={taglineId}
          className="sr-only"
        />
        <BotAvatar avatarKey={character.avatarKey} size={56} />
        <span className="min-w-0">
          <span className="block font-medium">
            {character.name}{' '}
            <span className="text-sm font-normal text-ink-subtle">{strengthText(character)}</span>
          </span>
          <Badge className="mt-0.5 inline-block bg-sunken">{styleName(character.style)}</Badge>
          <span id={taglineId} className="block text-sm text-ink-muted">
            {character.tagline}
          </span>
        </span>
      </label>
      <button
        type="button"
        onClick={onAbout}
        aria-label={`About ${character.name}`}
        className="shrink-0 rounded px-1 text-sm text-accent-strong underline"
      >
        About
      </button>
    </div>
  );
}

/** "Level 5 · ≈1650", "Level 8 · full strength", "Advanced" for Custom. */
function strengthText(character: BotCharacter): string {
  if (character.level === null) return 'Advanced';
  const elo = character.approxElo === null ? 'full strength' : `≈${character.approxElo}`;
  return `Level ${character.level} · ${elo}`;
}

/** The same, for screen readers: "Level 5, about 1650 Elo". */
function strengthSpoken(character: BotCharacter): string {
  if (character.level === null) return 'an exact strength you choose (Advanced)';
  const elo = character.approxElo === null ? 'full strength' : `about ${character.approxElo} Elo`;
  return `Level ${character.level}, ${elo}`;
}

/** "aggressive" → "Aggressive"; an unknown style is shown the same way. */
function styleName(style: string): string {
  return style.charAt(0).toUpperCase() + style.slice(1);
}
