/**
 * The docs pages' navigation (#117): search, no matches, "On this page" following the reading,
 * opening a #section link, and the "/" shortcut's exceptions.
 */
import { act, fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { errorBody, fakeBackend, renderApp } from '../../test/helpers.tsx';

/** IntersectionObserver for jsdom: tests say which headings are on screen. */
let observed: { callback: IntersectionObserverCallback; targets: Element[] }[] = [];
class FakeIntersectionObserver {
  targets: Element[] = [];
  readonly callback: IntersectionObserverCallback;
  constructor(callback: IntersectionObserverCallback) {
    this.callback = callback;
    observed.push(this);
  }
  observe(target: Element) {
    this.targets.push(target);
  }
  disconnect() {}
  unobserve() {}
}
function show(ids: string[], hidden: string[] = []) {
  for (const o of observed) {
    const entries = o.targets
      .filter((t) => ids.includes(t.id) || hidden.includes(t.id))
      .map((target) => ({ target, isIntersecting: ids.includes(target.id) }));
    o.callback(
      entries as unknown as IntersectionObserverEntry[],
      o as unknown as IntersectionObserver,
    );
  }
}

// The docs are loaded on demand (lazy): load them once here, with time to spare (slow with
// coverage on), instead of inside the first test's 1 s wait.
beforeAll(async () => {
  await import('./ui/DocsRoute.tsx');
}, 60_000);

beforeEach(() => {
  fakeBackend(() => ({ status: 401, body: errorBody('MISSING_TOKEN', 'Not logged in') }));
  observed = [];
  vi.stubGlobal('IntersectionObserver', FakeIntersectionObserver);
});
afterEach(() => vi.unstubAllGlobals());

const searchBox = () => screen.getAllByPlaceholderText('Search docs…')[0]!;

describe('search', () => {
  it('narrows the list to pages containing every word, in any order and case', async () => {
    renderApp('/docs/user-guide');
    await screen.findByRole('heading', { level: 1 });
    // The search box's label sits in the same list as the page links.
    const list = () => searchBox().closest('label')!.parentElement!;
    const before = within(list()).getAllByRole('link').length;
    await userEvent.type(searchBox(), 'RESIGN draw');
    const after = within(list()).getAllByRole('link').length;
    expect(after).toBeGreaterThan(1); // the overview link plus at least one page
    expect(after).toBeLessThan(before);
    await userEvent.clear(searchBox());
    expect(within(list()).getAllByRole('link')).toHaveLength(before);
  });

  it('no page matches → says so', async () => {
    renderApp('/docs/user-guide');
    await screen.findByRole('heading', { level: 1 });
    await userEvent.type(searchBox(), 'zzqqxx-nothing');
    expect((await screen.findAllByText(/No pages match “zzqqxx-nothing”/)).length).toBeGreaterThan(
      0,
    );
  });
});

describe('"On this page"', () => {
  it('highlights the first section that is on screen as you read', async () => {
    renderApp('/docs/user-guide');
    const toc = await screen.findByRole('navigation', { name: 'On this page' });
    const links = within(toc).getAllByRole('link');
    const [first, second] = links.map((l) => l.getAttribute('href')!.slice(1));
    await waitFor(() => expect(observed.length).toBeGreaterThan(0));

    act(() => show([second!]));
    expect(within(toc).getByRole('link', { current: 'location' })).toHaveAttribute(
      'href',
      `#${second}`,
    );
    act(() => show([first!]));
    expect(within(toc).getByRole('link', { current: 'location' })).toHaveAttribute(
      'href',
      `#${first}`,
    );
    act(() => show([], [first!, second!])); // both scrolled away: the last one stays highlighted
    expect(within(toc).getByRole('link', { current: 'location' })).toHaveAttribute(
      'href',
      `#${first}`,
    );
  });

  it('without IntersectionObserver (old browsers): no highlight, no error', async () => {
    vi.stubGlobal('IntersectionObserver', undefined);
    renderApp('/docs/user-guide');
    const toc = await screen.findByRole('navigation', { name: 'On this page' });
    expect(within(toc).queryByRole('link', { current: 'location' })).toBeNull();
  });
});

describe('opening a page', () => {
  it('a #section link scrolls to that section', async () => {
    const scroll = vi.fn();
    Element.prototype.scrollIntoView = scroll;
    renderApp('/docs/user-guide#past-games');
    await screen.findByRole('heading', { level: 1 });
    await waitFor(() => expect(scroll).toHaveBeenCalled());
  });

  it('a page without #section starts at the top', async () => {
    const scrollTo = vi.spyOn(window, 'scrollTo').mockImplementation(() => {});
    renderApp('/docs/game-rules');
    await screen.findByRole('heading', { level: 1 });
    expect(scrollTo).toHaveBeenCalledWith({ top: 0 });
  });
});

describe('the "/" shortcut', () => {
  it('is ignored with Ctrl/Cmd/Alt, and while typing in a field', async () => {
    renderApp('/docs');
    await screen.findAllByPlaceholderText('Search docs…');
    for (const modifier of [{ ctrlKey: true }, { metaKey: true }, { altKey: true }]) {
      fireEvent.keyDown(document.body, { key: '/', ...modifier });
      expect(document.activeElement).not.toBe(searchBox());
    }
    const other = document.createElement('textarea');
    document.body.append(other);
    other.focus();
    fireEvent.keyDown(other, { key: '/' });
    expect(document.activeElement).toBe(other);
    other.remove();
    fireEvent.keyDown(document.body, { key: 'a' });
    expect(document.activeElement).not.toBe(searchBox());
  });
});
