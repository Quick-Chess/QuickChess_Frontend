/**
 * The documentation section: /docs (overview) and /docs/:slug (one page).
 *
 * Public: readable without logging in. Loaded as its own bundle (see App.tsx), so players who
 * never open the docs don't download them.
 *
 * Layout (wide screens): navigation with search on the left, the page in the middle, "On this
 * page" on the right with the current section highlighted. On small screens the navigation folds
 * into a "Browse documentation" menu above the page and the contents list is hidden.
 */
import { useEffect, useMemo, useRef, useState, type ReactNode, type RefObject } from 'react';
import { Link, NavLink, useLocation, useParams } from 'react-router';
import { Markdown } from './Markdown.tsx';
import {
  DOCS,
  DOCS_SOURCE_URL,
  DOCS_UPDATED,
  GROUPS,
  findDoc,
  type Doc,
  type DocGroup,
} from './registry.ts';

/** Where readers report a problem: a new issue in the frontend repository. */
const REPORT_URL = 'https://github.com/subhrajeetDan/QuickChess_Frontend/issues/new';

const GROUP_ORDER: DocGroup[] = ['players', 'team'];

export default function DocsRoute() {
  const { slug } = useParams();
  const doc = findDoc(slug);

  useDocumentTitle(slug === undefined ? 'Documentation' : (doc?.title ?? 'Page not found'));

  return (
    <div className="grid gap-8 lg:grid-cols-[15rem_minmax(0,1fr)] xl:gap-12">
      <DocsNav current={slug} />
      {slug === undefined ? <DocsHome /> : doc ? <DocArticle doc={doc} /> : <DocNotFound />}
    </div>
  );
}

function useDocumentTitle(title: string) {
  useEffect(() => {
    document.title = `${title} · QuickChess Docs`;
    return () => {
      document.title = 'QuickChess';
    };
  }, [title]);
}

// ── Navigation ───────────────────────────────────────────────────────────────

function DocsNav({ current }: { current?: string }) {
  const [query, setQuery] = useState('');
  const matches = useMemo(() => {
    const words = query.trim().toLowerCase().split(/\s+/).filter(Boolean);
    if (words.length === 0) return DOCS;
    return DOCS.filter((doc) => {
      const text = `${doc.title} ${doc.description} ${doc.body}`.toLowerCase();
      return words.every((word) => text.includes(word));
    });
  }, [query]);
  useSearchShortcut();

  const list = (
    <div className="space-y-6">
      <label className="relative block">
        <span className="sr-only">Search the documentation</span>
        <span
          aria-hidden="true"
          className="pointer-events-none absolute inset-y-0 left-3 flex items-center text-stone-500"
        >
          ⌕
        </span>
        <input
          type="search"
          data-docs-search
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="Search docs…"
          className="w-full rounded-lg border border-stone-700 bg-stone-950/60 py-2 pr-9 pl-8 text-sm text-stone-100 placeholder:text-stone-500 outline-none focus:border-amber-500/60 focus:ring-2 focus:ring-amber-500/30"
        />
        <kbd
          aria-hidden="true"
          className="pointer-events-none absolute inset-y-0 right-2 my-auto flex h-5 items-center rounded border border-stone-700 px-1.5 text-[0.7rem] text-stone-500"
        >
          /
        </kbd>
      </label>

      <NavLink
        to="/docs"
        end
        className={({ isActive }) =>
          `block rounded-md px-3 py-1.5 text-sm font-medium ${
            isActive ? 'bg-amber-500/10 text-amber-300' : 'text-stone-300 hover:text-stone-100'
          }`
        }
      >
        Overview
      </NavLink>

      {GROUP_ORDER.map((group) => {
        const docs = matches.filter((doc) => doc.group === group);
        if (docs.length === 0) return null;
        return (
          <div key={group}>
            <p className="mb-2 px-3 text-xs font-semibold uppercase tracking-wider text-stone-500">
              {GROUPS[group].title}
            </p>
            <ul className="space-y-0.5 border-l border-stone-800">
              {docs.map((doc) => (
                <li key={doc.slug}>
                  <NavLink
                    to={`/docs/${doc.slug}`}
                    className={({ isActive }) =>
                      `-ml-px flex items-center gap-2 border-l px-3 py-1.5 text-sm transition-colors ${
                        isActive
                          ? 'border-amber-400 font-medium text-amber-300'
                          : 'border-transparent text-stone-400 hover:border-stone-500 hover:text-stone-100'
                      }`
                    }
                  >
                    <span aria-hidden="true" className="w-4 text-center text-base leading-none">
                      {doc.icon}
                    </span>
                    {doc.title}
                  </NavLink>
                </li>
              ))}
            </ul>
          </div>
        );
      })}

      {matches.length === 0 && (
        <p className="px-3 text-sm text-stone-500">No pages match “{query.trim()}”.</p>
      )}

      <p className="px-3 text-xs text-stone-600">Reviewed {DOCS_UPDATED}</p>
    </div>
  );

  const currentTitle = findDoc(current)?.title ?? 'Overview';
  return (
    <>
      {/* Small screens: a folding menu above the page. */}
      <details className="group rounded-xl border border-stone-700/70 bg-stone-950/40 lg:hidden">
        <summary className="flex cursor-pointer list-none items-center justify-between px-4 py-3 text-sm">
          <span>
            <span className="text-stone-500">Documentation · </span>
            <span className="font-medium text-stone-100">{currentTitle}</span>
          </span>
          <span
            aria-hidden="true"
            className="text-stone-500 transition-transform group-open:rotate-180"
          >
            ▾
          </span>
        </summary>
        <div className="border-t border-stone-800 p-4">{list}</div>
      </details>

      {/* Wide screens: a sticky column. */}
      <aside className="hidden lg:block">
        <nav
          aria-label="Documentation"
          className="sticky top-6 max-h-[calc(100vh-3rem)] overflow-y-auto pb-6"
        >
          {list}
        </nav>
      </aside>
    </>
  );
}

// ── Overview ─────────────────────────────────────────────────────────────────

const QUICK_START = [
  { step: '1', title: 'Create an account', text: 'Sign up with a username, email and password.' },
  {
    step: '2',
    title: 'Share your game link',
    text: 'Create a game in the lobby and send the link.',
  },
  { step: '3', title: 'Play', text: 'Your friend joins and the clocks start. 10 minutes each.' },
];

const KEY_FACTS = [
  { value: '10 min', label: 'per player, every game' },
  { value: '60 s', label: 'for White’s opening move' },
  { value: '60 s', label: 'to reconnect if you leave' },
  { value: '60 s', label: 'rematch window' },
];

function DocsHome() {
  return (
    <div className="min-w-0 space-y-12 pb-16">
      <header className="relative overflow-hidden rounded-2xl border border-stone-700/70 bg-linear-to-br from-amber-500/15 via-stone-900 to-stone-950 px-6 py-10 sm:px-10 sm:py-14">
        <span
          aria-hidden="true"
          className="pointer-events-none absolute -top-10 -right-4 select-none text-[11rem] leading-none text-amber-400/10 sm:text-[14rem]"
        >
          ♞
        </span>
        <p className="text-sm font-semibold uppercase tracking-widest text-amber-400">
          QuickChess documentation
        </p>
        <h1 className="mt-3 max-w-2xl text-3xl font-bold tracking-tight text-stone-50 sm:text-4xl">
          Fair, fast chess with friends. Here’s how it works.
        </h1>
        <p className="mt-4 max-w-2xl text-base leading-relaxed text-stone-300">
          Start playing in a minute, learn the rules, and find quick answers when something doesn’t
          work.
        </p>
        <div className="mt-8 flex flex-wrap gap-3">
          <Link
            to="/docs/getting-started"
            className="rounded-lg bg-amber-500 px-4 py-2 text-sm font-semibold text-stone-950 shadow-lg shadow-amber-500/20 hover:bg-amber-400"
          >
            Get started
          </Link>
          <Link
            to="/docs/faq"
            className="rounded-lg border border-stone-600 bg-stone-900/60 px-4 py-2 text-sm font-semibold text-stone-100 hover:border-stone-400"
          >
            Help &amp; FAQ
          </Link>
        </div>
      </header>

      <section aria-labelledby="quick-start" className="space-y-4">
        <h2 id="quick-start" className="text-xl font-semibold text-stone-50">
          Play in three steps
        </h2>
        <ol className="grid gap-3 md:grid-cols-3">
          {QUICK_START.map((item) => (
            <li
              key={item.step}
              className="flex gap-4 rounded-xl border border-stone-700/70 bg-stone-950/40 p-4"
            >
              <span
                aria-hidden="true"
                className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-amber-500 text-sm font-bold text-stone-950"
              >
                {item.step}
              </span>
              <span>
                <span className="block font-semibold text-stone-100">{item.title}</span>
                <span className="mt-1 block text-sm text-stone-400">{item.text}</span>
              </span>
            </li>
          ))}
        </ol>
      </section>

      <section aria-label="Key facts" className="grid grid-cols-2 gap-3 md:grid-cols-4">
        {KEY_FACTS.map((fact) => (
          <div
            key={fact.label}
            className="rounded-xl border border-stone-700/70 bg-stone-950/40 px-4 py-4"
          >
            <p className="text-2xl font-bold tabular-nums text-stone-50">{fact.value}</p>
            <p className="mt-1 text-sm text-stone-400">{fact.label}</p>
          </div>
        ))}
      </section>

      {GROUP_ORDER.map((group) => (
        <section key={group} aria-labelledby={`group-${group}`} className="space-y-4">
          <div>
            <h2 id={`group-${group}`} className="text-xl font-semibold text-stone-50">
              {GROUPS[group].title}
            </h2>
            <p className="mt-1 text-sm text-stone-400">{GROUPS[group].description}</p>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            {DOCS.filter((doc) => doc.group === group).map((doc) => (
              <DocCard key={doc.slug} doc={doc} />
            ))}
          </div>
        </section>
      ))}

      <section className="flex flex-col items-start justify-between gap-4 rounded-2xl border border-stone-700/70 bg-stone-950/40 p-6 sm:flex-row sm:items-center">
        <div>
          <h2 className="font-semibold text-stone-50">Still stuck?</h2>
          <p className="mt-1 text-sm text-stone-400">
            Check the FAQ, or tell us what went wrong and we’ll look into it.
          </p>
        </div>
        <div className="flex flex-wrap gap-3">
          <Link
            to="/docs/faq"
            className="rounded-lg border border-stone-600 px-4 py-2 text-sm font-semibold text-stone-100 hover:border-stone-400"
          >
            Read the FAQ
          </Link>
          <a
            href={REPORT_URL}
            target="_blank"
            rel="noopener noreferrer"
            className="rounded-lg bg-stone-100 px-4 py-2 text-sm font-semibold text-stone-950 hover:bg-white"
          >
            Report a problem ↗
          </a>
        </div>
      </section>
    </div>
  );
}

function DocCard({ doc }: { doc: Doc }) {
  return (
    <Link
      to={`/docs/${doc.slug}`}
      className="group relative flex gap-4 rounded-xl border border-stone-700/70 bg-stone-950/40 p-5 transition hover:-translate-y-0.5 hover:border-amber-500/50 hover:bg-stone-900 hover:shadow-xl hover:shadow-black/30"
    >
      <span
        aria-hidden="true"
        className="flex h-12 w-12 shrink-0 items-center justify-center rounded-lg border border-stone-700 bg-stone-900 text-3xl leading-none text-amber-300 group-hover:border-amber-500/50"
      >
        {doc.icon}
      </span>
      <span className="min-w-0">
        <span className="flex items-center gap-2 font-semibold text-stone-50">
          {doc.title}
          <span
            aria-hidden="true"
            className="text-amber-400 opacity-0 transition-opacity group-hover:opacity-100"
          >
            →
          </span>
        </span>
        <span className="mt-1 block text-sm leading-relaxed text-stone-400">{doc.description}</span>
        <span className="mt-3 block text-xs text-stone-500">{doc.readingMinutes} min read</span>
      </span>
    </Link>
  );
}

// ── One page ─────────────────────────────────────────────────────────────────

function DocArticle({ doc }: { doc: Doc }) {
  const contentRef = useRef<HTMLDivElement>(null);
  const headings = useHeadings(contentRef, doc.slug);
  const activeId = useActiveHeading(headings);
  useScrollToHash(doc.slug);

  const index = DOCS.indexOf(doc);
  const previous = DOCS[index - 1];
  const next = DOCS[index + 1];

  return (
    <div className="grid min-w-0 gap-10 xl:grid-cols-[minmax(0,1fr)_13rem]">
      <article className="min-w-0 pb-16">
        <nav aria-label="Breadcrumb" className="mb-6 text-sm text-stone-500">
          <Link to="/docs" className="hover:text-stone-200">
            Docs
          </Link>
          <span className="mx-2">/</span>
          <span>{GROUPS[doc.group].title}</span>
        </nav>

        <header className="mb-10 flex gap-5 border-b border-stone-800 pb-8">
          <span
            aria-hidden="true"
            className="hidden h-16 w-16 shrink-0 items-center justify-center rounded-2xl border border-amber-500/30 bg-linear-to-br from-amber-500/20 to-stone-900 text-4xl leading-none text-amber-300 sm:flex"
          >
            {doc.icon}
          </span>
          <div className="min-w-0">
            <h1 className="text-3xl font-bold tracking-tight text-stone-50 sm:text-4xl">
              {doc.title}
            </h1>
            <div className="mt-3 text-lg leading-relaxed text-stone-300 [&_a]:text-amber-300 [&_a]:underline [&_a]:underline-offset-4 [&_p]:m-0 [&_strong]:text-stone-100">
              <Markdown>{doc.lead}</Markdown>
            </div>
            <p className="mt-3 text-sm text-stone-500">
              {doc.readingMinutes} min read · Reviewed {DOCS_UPDATED}
            </p>
          </div>
        </header>

        <div ref={contentRef} className="doc-prose prose prose-invert prose-stone max-w-none">
          <Markdown>{doc.body}</Markdown>
        </div>

        <div className="mt-12 flex flex-wrap items-center justify-between gap-3 border-t border-stone-800 pt-6 text-sm text-stone-500">
          <p>
            Something unclear or wrong?{' '}
            <a
              href={REPORT_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="text-amber-300 hover:underline"
            >
              Tell us ↗
            </a>
          </p>
          <a
            href={`${DOCS_SOURCE_URL}/${doc.slug}.md`}
            target="_blank"
            rel="noopener noreferrer"
            className="hover:text-stone-200"
          >
            Edit this page on GitHub ↗
          </a>
        </div>

        <nav aria-label="More documentation" className="mt-8 grid gap-4 sm:grid-cols-2">
          {previous ? <PagerLink doc={previous} direction="previous" /> : <span />}
          {next && <PagerLink doc={next} direction="next" />}
        </nav>
      </article>

      <aside className="hidden xl:block">
        <TableOfContents headings={headings} activeId={activeId} />
      </aside>
    </div>
  );
}

function PagerLink({ doc, direction }: { doc: Doc; direction: 'previous' | 'next' }) {
  const isNext = direction === 'next';
  return (
    <Link
      to={`/docs/${doc.slug}`}
      className={`group rounded-xl border border-stone-700/70 px-5 py-4 transition hover:border-amber-500/50 hover:bg-stone-900 ${
        isNext ? 'text-right sm:col-start-2' : ''
      }`}
    >
      <span className="block text-xs uppercase tracking-wider text-stone-500">
        {isNext ? 'Next' : 'Previous'}
      </span>
      <span className="mt-1 block font-semibold text-stone-100 group-hover:text-amber-300">
        {isNext ? `${doc.title} →` : `← ${doc.title}`}
      </span>
    </Link>
  );
}

interface TocHeading {
  id: string;
  text: string;
  level: number;
}

/** The page's h2/h3 headings, read from the rendered page (so ids always match). */
function useHeadings(ref: RefObject<HTMLElement | null>, slug: string): TocHeading[] {
  const [headings, setHeadings] = useState<TocHeading[]>([]);
  useEffect(() => {
    const found = [...(ref.current?.querySelectorAll<HTMLElement>('h2[id], h3[id]') ?? [])];
    setHeadings(
      found.map((heading) => ({
        id: heading.id,
        // The heading's own text, without its "#" link.
        text: (heading.firstChild?.textContent ?? heading.textContent ?? '').trim(),
        level: heading.tagName === 'H2' ? 2 : 3,
      })),
    );
  }, [ref, slug]);
  return headings;
}

/** The section being read: the last heading that has scrolled past the top third. */
function useActiveHeading(headings: TocHeading[]): string | undefined {
  const [active, setActive] = useState<string>();
  useEffect(() => {
    if (headings.length === 0 || typeof IntersectionObserver === 'undefined') return;
    const visible = new Set<string>();
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) visible.add(entry.target.id);
          else visible.delete(entry.target.id);
        }
        const first = headings.find((heading) => visible.has(heading.id));
        if (first) setActive(first.id);
      },
      { rootMargin: '0px 0px -65% 0px' },
    );
    for (const heading of headings) {
      const element = document.getElementById(heading.id);
      if (element) observer.observe(element);
    }
    return () => observer.disconnect();
  }, [headings]);
  return active;
}

/** Opening a page (or a link with #section) goes to the top, or to that section. */
function useScrollToHash(slug: string) {
  const { hash } = useLocation();
  useEffect(() => {
    if (!hash) {
      window.scrollTo({ top: 0 });
      return;
    }
    const frame = requestAnimationFrame(() => {
      document.getElementById(decodeURIComponent(hash.slice(1)))?.scrollIntoView();
    });
    return () => cancelAnimationFrame(frame);
  }, [slug, hash]);
}

function TableOfContents({ headings, activeId }: { headings: TocHeading[]; activeId?: string }) {
  if (headings.length === 0) return null;
  return (
    <nav
      aria-label="On this page"
      className="sticky top-6 max-h-[calc(100vh-3rem)] overflow-y-auto"
    >
      <p className="mb-3 text-xs font-semibold uppercase tracking-wider text-stone-500">
        On this page
      </p>
      <ul className="space-y-1 border-l border-stone-800 text-sm">
        {headings.map((heading) => (
          <li key={heading.id}>
            <a
              href={`#${heading.id}`}
              aria-current={heading.id === activeId ? 'location' : undefined}
              className={`-ml-px block border-l py-1 leading-snug transition-colors ${
                heading.level === 3 ? 'pl-6' : 'pl-3'
              } ${
                heading.id === activeId
                  ? 'border-amber-400 text-amber-300'
                  : 'border-transparent text-stone-500 hover:text-stone-200'
              }`}
            >
              {heading.text}
            </a>
          </li>
        ))}
      </ul>
    </nav>
  );
}

function DocNotFound(): ReactNode {
  return (
    <div className="space-y-4 py-10">
      <p className="text-5xl text-stone-600" aria-hidden="true">
        ♚
      </p>
      <h1 className="text-2xl font-semibold text-stone-50">This page doesn’t exist</h1>
      <p className="text-stone-400">
        It may have moved. Choose a page from the list, or go back to the overview.
      </p>
      <Link
        to="/docs"
        className="inline-block rounded-lg bg-amber-500 px-4 py-2 text-sm font-semibold text-stone-950 hover:bg-amber-400"
      >
        Documentation overview
      </Link>
    </div>
  );
}

/** "/" anywhere on a docs page (outside a text field) jumps to the search box. */
function useSearchShortcut() {
  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      if (event.key !== '/' || event.ctrlKey || event.metaKey || event.altKey) return;
      const target = event.target as HTMLElement | null;
      if (target?.closest('input, textarea, select, [contenteditable="true"]')) return;
      // Two search boxes exist (folding menu on small screens, sidebar on wide ones): the visible one.
      const boxes = [...document.querySelectorAll<HTMLInputElement>('[data-docs-search]')];
      const box = boxes.find((input) => input.offsetParent !== null) ?? boxes[0];
      if (!box) return;
      event.preventDefault();
      box.focus();
    }
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, []);
}
