/**
 * The artwork of the computer opponents' faces (GitHub issue #127): one entry per avatarKey, and
 * the neutral face. Drawn by BotAvatar.tsx, which tells the whole story.
 */
import type { ReactNode } from 'react';

/** Shared strokes: dark features on a light face. */
const INK = '#1c1917';

/** An eye: a dark dot (a plain function, not a component: this file holds data). */
function eye(cx: number, cy: number, r = 3.2) {
  return <circle cx={cx} cy={cy} r={r} fill={INK} />;
}

export const ART: Record<string, { bg: string; art: ReactNode }> = {
  // Pip, level 1: a seedling, eager and wide-eyed.
  pip: {
    bg: '#f59e0b',
    art: (
      <>
        <path d="M32 18c0-6 4-10 10-10-1 6-5 9-10 10z" fill="#4d7c0f" />
        <path d="M32 18c0-5-3-8-8-8 0 5 3 8 8 8z" fill="#65a30d" />
        <path d="M32 17v6" stroke="#4d7c0f" strokeWidth="2.5" strokeLinecap="round" />
        <circle cx="32" cy="38" r="16" fill="#fef3c7" />
        {eye(26, 36, 3.8)}
        {eye(38, 36, 3.8)}
        <circle cx="27.2" cy="34.8" r="1.2" fill="#fff" />
        <circle cx="39.2" cy="34.8" r="1.2" fill="#fff" />
        <path
          d="M27 44q5 4 10 0"
          stroke={INK}
          strokeWidth="2.5"
          fill="none"
          strokeLinecap="round"
        />
      </>
    ),
  },
  // Bramble, level 2: a calm hedgehog, eyes half closed.
  bramble: {
    bg: '#15803d',
    art: (
      <>
        <path d="M12 38l4-12-1-8 8 3 5-9 4 8 7-7 2 9 8-3-1 9 5 8z" fill="#78350f" />
        <ellipse cx="32" cy="40" rx="16" ry="13" fill="#fde68a" />
        <path
          d="M23 38q3 2 6 0M35 38q3 2 6 0"
          stroke={INK}
          strokeWidth="2.5"
          fill="none"
          strokeLinecap="round"
        />
        <circle cx="32" cy="44" r="2.6" fill={INK} />
        <path d="M29 48q3 2 6 0" stroke={INK} strokeWidth="2" fill="none" strokeLinecap="round" />
      </>
    ),
  },
  // Juno, level 3: a fox with a wink, always up to something.
  juno: {
    bg: '#0f766e',
    art: (
      <>
        <path d="M14 14l12 12H16zM50 14L38 26h10z" fill="#ea580c" />
        <path d="M16 26h32l-6 18-10 8-10-8z" fill="#f97316" />
        <path d="M22 40l10 12 10-12-10 4z" fill="#fff7ed" />
        <path d="M22 33q3-3 6 0" stroke={INK} strokeWidth="2.6" fill="none" strokeLinecap="round" />
        {eye(39, 33)}
        <circle cx="32" cy="45" r="2.4" fill={INK} />
      </>
    ),
  },
  // Ferris, level 4: an owl, patient, with big round eyes.
  ferris: {
    bg: '#4338ca',
    art: (
      <>
        <path d="M17 18l7 6M47 18l-7 6" stroke="#a16207" strokeWidth="4" strokeLinecap="round" />
        <ellipse cx="32" cy="38" rx="17" ry="18" fill="#ca8a04" />
        <circle cx="25" cy="34" r="7" fill="#fef9c3" />
        <circle cx="39" cy="34" r="7" fill="#fef9c3" />
        {eye(25, 34, 3.4)}
        {eye(39, 34, 3.4)}
        <path d="M29 42l3 5 3-5z" fill="#ea580c" />
        <path
          d="M24 50q8 4 16 0"
          stroke="#a16207"
          strokeWidth="2"
          fill="none"
          strokeLinecap="round"
        />
      </>
    ),
  },
  // Vera, level 5: flame hair and a determined look, straight for the king.
  vera: {
    bg: '#9f1239',
    art: (
      <>
        <path
          d="M16 34c-2-12 4-22 10-24-1 5 2 7 4 3 2-4 6-5 8-3-2 4 3 6 6 2 4 5 6 12 4 22z"
          fill="#f97316"
        />
        <path d="M22 30c1-8 6-12 10-12 4 0 9 4 10 12" fill="#facc15" />
        <circle cx="32" cy="38" r="14" fill="#fed7aa" />
        <path d="M23 32l7 2M41 32l-7 2" stroke={INK} strokeWidth="2.6" strokeLinecap="round" />
        {eye(27, 37, 2.8)}
        {eye(37, 37, 2.8)}
        <path d="M27 45h10" stroke={INK} strokeWidth="2.6" strokeLinecap="round" />
      </>
    ),
  },
  // Atlas, level 6: a stone block with a steady gaze, hard to break down.
  atlas: {
    bg: '#475569',
    art: (
      <>
        <rect x="15" y="16" width="34" height="34" rx="6" fill="#cbd5e1" />
        <path d="M15 26h34" stroke="#94a3b8" strokeWidth="2" />
        <path d="M22 33h7M35 33h7" stroke={INK} strokeWidth="3.2" strokeLinecap="round" />
        <path d="M25 43h14" stroke={INK} strokeWidth="2.8" strokeLinecap="round" />
        <path d="M20 20h4M40 46h5" stroke="#94a3b8" strokeWidth="2" strokeLinecap="round" />
      </>
    ),
  },
  // Orion, level 7: a night-sky face with a star and the hunter's three-star belt.
  orion: {
    bg: '#1e3a8a',
    art: (
      <>
        <circle cx="32" cy="34" r="17" fill="#e0e7ff" />
        <path d="M32 9l2 5 5 .5-4 3.5 1.2 5L32 20.5 27.8 23l1.2-5-4-3.5 5-.5z" fill="#fde047" />
        {eye(26, 33)}
        {eye(38, 33)}
        <path
          d="M27 41q5 3 10 0"
          stroke={INK}
          strokeWidth="2.4"
          fill="none"
          strokeLinecap="round"
        />
        <circle cx="24" cy="54" r="2" fill="#fde047" />
        <circle cx="32" cy="55" r="2" fill="#fde047" />
        <circle cx="40" cy="56" r="2" fill="#fde047" />
      </>
    ),
  },
  // Zenith, level 8: a peak with glowing eyes, the engine with nothing held back.
  zenith: {
    bg: '#581c87',
    art: (
      <>
        <path d="M10 52L32 12l22 40z" fill="#e9d5ff" />
        <path d="M24 26l8-14 8 14-4-2-4 4-4-4z" fill="#fff" />
        <circle cx="26" cy="38" r="4" fill="#22d3ee" />
        <circle cx="38" cy="38" r="4" fill="#22d3ee" />
        <circle cx="26" cy="38" r="1.6" fill={INK} />
        <circle cx="38" cy="38" r="1.6" fill={INK} />
        <path d="M27 46h10" stroke={INK} strokeWidth="2.4" strokeLinecap="round" />
      </>
    ),
  },
  // Custom: no character, just the strength you set (two sliders).
  custom: {
    bg: '#57534e',
    art: (
      <>
        <path d="M16 24h32M16 40h32" stroke="#e7e5e4" strokeWidth="4" strokeLinecap="round" />
        <circle cx="38" cy="24" r="6" fill="#f59e0b" stroke="#e7e5e4" strokeWidth="2.5" />
        <circle cx="25" cy="40" r="6" fill="#f59e0b" stroke="#e7e5e4" strokeWidth="2.5" />
      </>
    ),
  },
};

/** The neutral face: a computer chip, for an unknown key or a game without a character. */
export const FALLBACK: { bg: string; art: ReactNode } = {
  bg: '#44403c',
  art: (
    <g fill="none" stroke="#e7e5e4" strokeWidth="3" strokeLinecap="round">
      <rect x="20" y="20" width="24" height="24" rx="4" />
      <rect x="27" y="27" width="10" height="10" rx="1" />
      <path d="M27 13v7M37 13v7M27 44v7M37 44v7M13 27h7M13 37h7M44 27h7M44 37h7" />
    </g>
  ),
};

/** The avatar keys with their own artwork (tests, and the docs' list). */
export const BOT_AVATAR_KEYS = Object.keys(ART);

/** Is there artwork for this key? (Else the neutral face is shown.) */
export function hasBotAvatar(key: string | null | undefined): boolean {
  return key != null && Object.hasOwn(ART, key);
}
