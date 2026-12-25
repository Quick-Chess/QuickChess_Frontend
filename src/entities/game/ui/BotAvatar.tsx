/**
 * The computer opponents' faces (GitHub issue #127; backend #141). Original artwork, drawn for
 * QuickChess in botAvatarArt.tsx (no real people, no other products' characters): one style for all,
 * a round badge with its own background colour and a simple face built from bold shapes, so it
 * reads at 32 px and stays crisp at 160 px on light and dark pages. Rights and sources:
 * docs/dev/bot-avatars.md.
 *
 * Chosen by the character's `avatarKey` (GET /bots) or the saved game's `characterId` (the
 * backend uses the same string for both). An unknown key, or a game without a character (a
 * custom strength before #141, or an older server), shows the neutral computer face: a new
 * backend character never breaks the app.
 */
import { useId } from 'react';
import { ART, FALLBACK, hasBotAvatar } from './botAvatarArt.tsx';

/**
 * A character's face, `size` px square. With `label` it is an image with that name (screen
 * readers say it); without, it is decoration (the name is next to it).
 */
export function BotAvatar(props: {
  avatarKey: string | null | undefined;
  size?: number;
  label?: string;
  className?: string;
}) {
  const { avatarKey, size = 32, label, className } = props;
  // Each badge its own clip id: ids are page-wide, and several badges share a page.
  const clipId = useId();
  const known = hasBotAvatar(avatarKey);
  const { bg, art } = known ? ART[avatarKey as string] : FALLBACK;
  return (
    <svg
      viewBox="0 0 64 64"
      width={size}
      height={size}
      data-avatar={known ? avatarKey : 'fallback'}
      className={`shrink-0 ${className ?? ''}`}
      {...(label ? { role: 'img', 'aria-label': label } : { 'aria-hidden': true })}
    >
      <defs>
        <clipPath id={clipId}>
          <circle cx="32" cy="32" r="32" />
        </clipPath>
      </defs>
      <g clipPath={`url(#${clipId})`}>
        <rect width="64" height="64" fill={bg} />
        {art}
      </g>
      {/* A thin ring: the badge keeps its edge on any background, light or dark. */}
      <circle
        cx="32"
        cy="32"
        r="31"
        fill="none"
        stroke="#ffffff"
        strokeOpacity="0.25"
        strokeWidth="2"
      />
    </svg>
  );
}
