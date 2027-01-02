/**
 * The documentation pages shown at /docs. The Markdown files live in the repository's `docs/`
 * folder (readable on their own in the repository) and are bundled at build time: no request
 * to the backend is needed to read them.
 *
 * Adding a page: add the file to docs/, import it into `sources` below, then add one entry to
 * ENTRIES (order = navigation order).
 */

import gettingStarted from '../../../../docs/getting-started.md';
import userGuide from '../../../../docs/user-guide.md';
import gameRules from '../../../../docs/game-rules.md';
import faq from '../../../../docs/faq.md';
import installOnAndroid from '../../../../docs/install-on-android.md';
import installOnIphone from '../../../../docs/install-on-iphone.md';
import privacyAndData from '../../../../docs/privacy-and-data.md';
import prd from '../../../../docs/prd.md';
import userEventJourney from '../../../../docs/user-event-journey.md';
import eventsReference from '../../../../docs/events-reference.md';
import issues from '../../../../docs/issues.md';
import adminGuide from '../../../../docs/admin-guide.md';

/** Each page's Markdown, by slug (imported as text at build time; see next.config.ts). */
const sources: Record<string, string> = {
  'getting-started': gettingStarted,
  'user-guide': userGuide,
  'game-rules': gameRules,
  faq: faq,
  'install-on-android': installOnAndroid,
  'install-on-iphone': installOnIphone,
  'privacy-and-data': privacyAndData,
  prd: prd,
  'user-event-journey': userEventJourney,
  'events-reference': eventsReference,
  issues: issues,
  'admin-guide': adminGuide,
};

export type DocGroup = 'players' | 'team';

export interface Doc {
  /** URL part: /docs/<slug>. Also the file name without ".md". */
  slug: string;
  title: string;
  description: string;
  group: DocGroup;
  /** A chess glyph shown as the page's icon. */
  icon: string;
  /** The Markdown body, without its title and lead paragraph (the page header shows those). */
  body: string;
  /** The file's first paragraph: the page's subtitle. Falls back to the description. */
  lead: string;
  readingMinutes: number;
}

export const GROUPS: Record<DocGroup, { title: string; description: string }> = {
  players: {
    title: 'Player guide',
    description: 'Start playing, learn the rules, and find quick answers.',
  },
  team: {
    title: 'Product & engineering',
    description: 'How QuickChess works under the hood, what is planned, and what is being fixed.',
  },
};

/** Where the Markdown files live, for the "Edit this page" link. */
export const DOCS_SOURCE_URL = 'https://github.com/Quick-Chess/QuickChess_Frontend/blob/main/docs';

/** Last time the documents were reviewed against the code. */
export const DOCS_UPDATED = '15 December 2026';

const ENTRIES: Omit<Doc, 'body' | 'lead' | 'readingMinutes'>[] = [
  {
    slug: 'getting-started',
    title: 'Get started',
    description: 'Play your first game with a friend in under a minute.',
    group: 'players',
    icon: '♙',
  },
  {
    slug: 'user-guide',
    title: 'User guide',
    description: 'Every screen and button: your account, the lobby, playing and history.',
    group: 'players',
    icon: '♘',
  },
  {
    slug: 'game-rules',
    title: 'Game rules',
    description: 'Clocks, the 60-second rules, draws, and every way a game can end.',
    group: 'players',
    icon: '♖',
  },
  {
    slug: 'faq',
    title: 'FAQ',
    description: 'Quick answers about links, connections, clocks and sound.',
    group: 'players',
    icon: '♗',
  },
  {
    slug: 'install-on-android',
    title: 'Install on Android',
    description: 'Get the Android app, how it updates itself, and what to do if installing fails.',
    group: 'players',
    icon: '♚',
  },
  {
    slug: 'install-on-iphone',
    title: 'Install on iPhone',
    description:
      'Add QuickChess to your Home Screen: full-screen, starts in the lobby, updates itself.',
    group: 'players',
    icon: '♛',
  },
  {
    slug: 'privacy-and-data',
    title: 'Your data & privacy',
    description: 'What we store, who can see it, cookies, and how long data is kept.',
    group: 'players',
    icon: '♔',
  },
  {
    slug: 'prd',
    title: 'Product requirements',
    description: 'Goals, users, requirements with status, roadmap and success metrics.',
    group: 'team',
    icon: '♕',
  },
  {
    slug: 'user-event-journey',
    title: 'How a game works',
    description: 'Every event from login to the final move, with diagrams and all branches.',
    group: 'team',
    icon: '♞',
  },
  {
    slug: 'events-reference',
    title: 'Technical reference',
    description: 'HTTP endpoints, WebSocket messages, close codes, error codes and timers.',
    group: 'team',
    icon: '♜',
  },
  {
    slug: 'issues',
    title: 'Known issues & roadmap',
    description: 'What we are fixing and building next, with links to every GitHub issue.',
    group: 'team',
    icon: '♝',
  },
  {
    slug: 'admin-guide',
    title: 'Admin guide',
    description: 'The admin area: live numbers, the logs, and banning or signing out players.',
    group: 'team',
    icon: '♟',
  },
];

/**
 * "# Title\n\nLead paragraph.\n\nrest" → { lead: 'Lead paragraph.', body: 'rest' }. The lead is only
 * taken when it is plain text (not a heading, callout, table, list or code).
 */
function splitPage(markdown: string): { lead?: string; body: string } {
  const text = markdown.replace(/^\s*# .*\r?\n/, '').trimStart();
  const match = /^([^\n]+(?:\r?\n[^\n]+)*)(?:\r?\n\s*\r?\n|\s*$)/.exec(text);
  const first = match?.[1];
  if (!first || /^\s*([#>|\-*\d`!<]|\[!)/.test(first)) return { body: text };
  return {
    lead: first.replace(/\s*\r?\n\s*/g, ' ').trim(),
    body: text.slice(match[0].length).trimStart(),
  };
}

function readingMinutes(markdown: string): number {
  const words = markdown
    .replace(/```[\s\S]*?```/g, '')
    .split(/\s+/)
    .filter(Boolean).length;
  return Math.max(1, Math.round(words / 220));
}

export const DOCS: Doc[] = ENTRIES.flatMap((entry) => {
  const source = sources[entry.slug];
  if (source === undefined) return []; // a listed file that doesn't exist: leave it out
  const { lead, body } = splitPage(source);
  return [
    { ...entry, body, lead: lead ?? entry.description, readingMinutes: readingMinutes(body) },
  ];
});

export function findDoc(slug: string | undefined): Doc | undefined {
  return DOCS.find((doc) => doc.slug === slug);
}

/**
 * A link written for the Markdown files ("faq.md#sound", "README.md") → the page's address
 * ("/docs/faq#sound", "/docs"). Undefined if it isn't a link to another document.
 */
export function docHref(href: string): string | undefined {
  const match = /^(?:\.\/)?([\w-]+)\.md(#.*)?$/.exec(href);
  if (!match) return undefined;
  const [, name, hash = ''] = match;
  return name === 'README' ? `/docs${hash}` : `/docs/${name}${hash}`;
}
