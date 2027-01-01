/**
 * The documentation pages (/docs): public, every listed page renders, links between documents
 * stay inside the app, and an unknown page says so.
 */
import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it } from 'vitest';
import { errorBody, fakeBackend, renderApp } from '../../test/helpers.tsx';
import { slugify } from './lib/headings.ts';
import { DOCS, docHref } from './model/registry.ts';

beforeEach(() => {
  // Not logged in: the docs must not need a session.
  fakeBackend(() => ({ status: 401, body: errorBody('MISSING_TOKEN', 'Not logged in') }));
});

describe('docs pages', () => {
  it('every page in the list has its Markdown file', () => {
    expect(DOCS.map((doc) => doc.slug)).toEqual([
      'getting-started',
      'user-guide',
      'game-rules',
      'faq',
      'install-on-android',
      'install-on-iphone',
      'privacy-and-data',
      'prd',
      'user-event-journey',
      'events-reference',
      'issues',
      'admin-guide',
    ]);
    for (const doc of DOCS) expect(doc.body.length).toBeGreaterThan(200);
  });

  it('overview: open without logging in, with a card for every page', async () => {
    renderApp('/docs');

    // Rendering every card takes over a second when the whole suite runs in parallel.
    await screen.findByRole(
      'heading',
      { name: /Fair, fast chess with friends/ },
      { timeout: 5000 },
    );
    for (const doc of DOCS) {
      expect(screen.getAllByRole('link', { name: new RegExp(doc.title) }).length).toBeGreaterThan(
        0,
      );
    }
    // The header links to the docs for logged-out visitors too.
    expect(screen.getByRole('link', { name: 'Docs' })).toHaveAttribute('href', '/docs');
  });

  it('a page: title, sections with ids, and links to other docs stay in the app', async () => {
    renderApp('/docs/user-guide');

    await screen.findByRole('heading', { level: 1, name: 'User guide' });
    const section = screen.getByRole('heading', { level: 2, name: /Your account/ });
    expect(section).toHaveAttribute('id', 'your-account');

    const article = screen.getByRole('article');
    const faqLinks = within(article).getAllByRole('link', { name: 'FAQ' });
    expect(faqLinks[0]).toHaveAttribute('href', '/docs/faq');
    // Every page offers an edit link to its Markdown source.
    expect(screen.getByRole('link', { name: /Edit this page on GitHub/ })).toHaveAttribute(
      'href',
      'https://github.com/Quick-Chess/QuickChess_Frontend/blob/main/docs/user-guide.md',
    );
  });

  it('callouts: "> [!WARNING]" becomes a labelled callout without the marker', async () => {
    renderApp('/docs/user-guide');

    await screen.findByRole('heading', { level: 1, name: 'User guide' });
    const warning = screen.getByRole('complementary', { name: 'Warning' });
    expect(warning).toHaveTextContent(/cancelled/);
    expect(warning).not.toHaveTextContent('[!WARNING]');
  });

  it('"/" jumps to the search box', async () => {
    const user = userEvent.setup();
    renderApp('/docs');
    await screen.findByRole('heading', { name: /Fair, fast chess with friends/ });

    await user.keyboard('/');
    expect(document.activeElement).toHaveAttribute('data-docs-search');
  });

  it('an unknown page says so', async () => {
    renderApp('/docs/nothing-here');

    await screen.findByRole('heading', { name: 'This page doesn’t exist' });
  });
});

describe('games against the computer in the docs (#62)', () => {
  it('the user guide: playing the computer, and the Stockfish credit with its licence', async () => {
    renderApp('/docs/user-guide');

    await screen.findByRole('heading', { level: 1, name: 'User guide' });
    expect(screen.getByRole('heading', { level: 2, name: /Playing the computer/ })).toHaveAttribute(
      'id',
      'playing-the-computer',
    );
    const credits = screen.getByRole('heading', { level: 2, name: /Credits/ });
    expect(credits).toHaveAttribute('id', 'credits');
    const article = screen.getByRole('article');
    expect(within(article).getByRole('link', { name: 'Stockfish' })).toHaveAttribute(
      'href',
      'https://stockfishchess.org',
    );
    expect(
      within(article).getByRole('link', { name: 'GNU General Public License v3' }),
    ).toBeInTheDocument();
  });

  it('the game rules: the rules for games against the computer', async () => {
    renderApp('/docs/game-rules');

    await screen.findByRole('heading', { level: 1, name: 'Game rules' });
    expect(
      screen.getByRole('heading', { level: 2, name: /Games against the computer/ }),
    ).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 3, name: /Aborted games/ })).toBeInTheDocument();
    expect(screen.getByRole('article')).toHaveTextContent(/5 minutes/);
  });

  it('the FAQ and the technical reference cover it too', async () => {
    renderApp('/docs/faq');
    await screen.findByRole('heading', { level: 2, name: /Playing the computer/ });
  });

  it('the technical reference: the bot endpoints and timers', async () => {
    renderApp('/docs/events-reference');
    const article = await screen.findByRole('article');
    expect(article).toHaveTextContent('POST /games/bot');
    expect(article).toHaveTextContent('BOT_ABANDON_TIMEOUT_MS');
  });
});

describe('docs links and headings', () => {
  it('links between Markdown files become app addresses', () => {
    expect(docHref('faq.md')).toBe('/docs/faq');
    expect(docHref('issues.md#h1-the-websocket')).toBe('/docs/issues#h1-the-websocket');
    expect(docHref('README.md')).toBe('/docs');
    expect(docHref('https://example.com')).toBeUndefined();
    expect(docHref('#section')).toBeUndefined();
  });

  it('heading ids follow GitHub, so links written for the repository work here too', () => {
    expect(slugify('Phase 3 — Accounts and growth')).toBe('phase-3--accounts-and-growth');
    expect(slugify('The 60-second rules')).toBe('the-60-second-rules');
    expect(slugify('H2. A move can get stuck on the board and block the player')).toBe(
      'h2-a-move-can-get-stuck-on-the-board-and-block-the-player',
    );
  });

  it('every link from one document to another points at a page and section that exist', () => {
    const pages = new Map(DOCS.map((doc) => [doc.slug, doc.body]));
    const headingIds = (body: string) =>
      new Set(
        [...body.matchAll(/^#{2,4} (.+)$/gm)].map((match) =>
          slugify(match[1]!.replace(/[`*_]/g, '')),
        ),
      );

    for (const doc of DOCS) {
      for (const [, target] of doc.body.matchAll(/\]\(([^)]+)\)/g)) {
        const href = docHref(target!);
        if (!href || href === '/docs' || href.startsWith('/docs#')) continue;
        const [path, hash] = href.replace('/docs/', '').split('#');
        expect(pages.has(path!), `${doc.slug} → ${target}`).toBe(true);
        if (hash)
          expect(headingIds(pages.get(path!)!).has(hash), `${doc.slug} → ${target}`).toBe(true);
      }
    }
  });
});

describe('diagrams', () => {
  it('no ";" inside a Mermaid diagram (Mermaid reads it as the end of a line and the diagram fails)', () => {
    const broken = DOCS.flatMap((doc) =>
      [...doc.body.matchAll(/```mermaid\n([\s\S]*?)```/g)]
        .flatMap((match) => match[1]!.split('\n'))
        .filter((line) => line.includes(';'))
        .map((line) => `${doc.slug}: ${line.trim()}`),
    );
    expect(broken).toEqual([]);
  });
});

describe('docs bundle', () => {
  it('the rest of the app imports the docs only through index.ts (so they stay lazy-loaded)', () => {
    // Vite's glob import: every source file outside this feature, read as text.
    const files = import.meta.glob<string>(['/src/**/*.{ts,tsx}', '!/src/features/docs/**'], {
      query: '?raw',
      import: 'default',
      eager: true,
    });
    const deepImports = Object.entries(files)
      .filter(([, source]) => /from '[^']*features\/docs\/(?!index\.ts')/.test(source))
      .map(([file]) => file);
    expect(deepImports).toEqual([]);
    // And the one entry point loads the pages with a dynamic import.
    const entry = import.meta.glob<string>('/src/features/docs/DocsPage.tsx', {
      query: '?raw',
      import: 'default',
      eager: true,
    });
    expect(Object.values(entry)[0]).toMatch(/lazy\(\(\) => import\('\.\/ui\/DocsRoute\.tsx'\)\)/);
  });
});
