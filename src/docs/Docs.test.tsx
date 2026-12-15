/**
 * The documentation pages (/docs): public, every listed page renders, links between documents
 * stay inside the app, and an unknown page says so.
 */
import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it } from 'vitest';
import { errorBody, fakeBackend, renderApp } from '../test/helpers.tsx';
import { slugify } from './headings.ts';
import { DOCS, docHref } from './registry.ts';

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
      'privacy-and-data',
      'prd',
      'user-event-journey',
      'events-reference',
      'issues',
    ]);
    for (const doc of DOCS) expect(doc.body.length).toBeGreaterThan(200);
  });

  it('overview: open without logging in, with a card for every page', async () => {
    renderApp('/docs');

    await screen.findByRole('heading', { name: /Fair, fast chess with friends/ });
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
      'https://github.com/subhrajeetDan/QuickChess_Frontend/blob/main/docs/user-guide.md',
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
