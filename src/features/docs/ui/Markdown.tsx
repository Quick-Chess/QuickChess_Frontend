/**
 * Renders one documentation page's Markdown with the site's look:
 *   - GitHub-flavoured Markdown (tables, task lists) through remark-gfm
 *   - headings get GitHub-style ids and a "#" link to copy
 *   - links to other docs ("faq.md#sound") become in-app links (/docs/faq#sound)
 *   - ```mermaid code blocks are drawn as diagrams
 *   - wide tables scroll sideways instead of breaking the layout
 *   - GitHub alerts ("> [!TIP]") become coloured callouts (see alerts.ts)
 * Raw HTML in the Markdown is not rendered (react-markdown's default), so a document can't
 * inject markup.
 */
import type { ComponentPropsWithoutRef, ReactNode } from 'react';
import ReactMarkdown, { type Components } from 'react-markdown';
import { Link } from 'react-router';
import remarkGfm from 'remark-gfm';
import { rehypeAlerts, type AlertKind } from '../lib/alerts.ts';
import { rehypeHeadingIds } from '../lib/headings.ts';
import { Mermaid } from './Mermaid.tsx';
import { docHref } from '../model/registry.ts';

function Heading({ level, id, children }: { level: 2 | 3 | 4; id?: string; children: ReactNode }) {
  const Tag = `h${level}` as const;
  return (
    <Tag id={id} className="group scroll-mt-24">
      {children}
      {id && (
        <a
          href={`#${id}`}
          aria-label="Link to this section"
          className="ml-2 font-normal text-stone-400 no-underline opacity-0 transition-opacity group-hover:opacity-100 hover:text-amber-400 focus:opacity-100"
        >
          #
        </a>
      )}
    </Tag>
  );
}

function DocLink({ href = '', children }: ComponentPropsWithoutRef<'a'>) {
  const internal = docHref(href);
  if (internal) return <Link to={internal}>{children}</Link>;
  if (/^https?:\/\//.test(href)) {
    return (
      <a href={href} target="_blank" rel="noopener noreferrer">
        {children}
        <span aria-hidden="true" className="ml-0.5 text-xs">
          ↗
        </span>
      </a>
    );
  }
  return <a href={href}>{children}</a>;
}

const CALLOUTS: Record<AlertKind, { label: string; icon: string; className: string }> = {
  note: {
    label: 'Note',
    icon: 'ℹ',
    className: 'border-sky-500/40 bg-sky-500/10 [&_.callout-head]:text-sky-300',
  },
  tip: {
    label: 'Tip',
    icon: '✦',
    className: 'border-emerald-500/40 bg-emerald-500/10 [&_.callout-head]:text-emerald-300',
  },
  important: {
    label: 'Important',
    icon: '!',
    className: 'border-violet-500/40 bg-violet-500/10 [&_.callout-head]:text-violet-300',
  },
  warning: {
    label: 'Warning',
    icon: '⚠',
    className: 'border-amber-500/40 bg-amber-500/10 [&_.callout-head]:text-amber-300',
  },
  caution: {
    label: 'Caution',
    icon: '⛔',
    className: 'border-red-500/40 bg-red-500/10 [&_.callout-head]:text-red-300',
  },
};

function Callout({ kind, children }: { kind: AlertKind; children: ReactNode }) {
  const style = CALLOUTS[kind];
  return (
    <aside
      aria-label={style.label}
      className={`not-prose my-6 rounded-xl border px-4 py-3 text-[0.95rem] leading-relaxed text-stone-200 [&_a]:text-amber-300 [&_a]:underline [&_code]:rounded [&_code]:bg-stone-900/70 [&_code]:px-1 [&_p]:m-0 [&_p+p]:mt-2 [&_strong]:text-stone-50 ${style.className}`}
    >
      <p className="callout-head mb-1 flex items-center gap-2 text-xs font-semibold uppercase tracking-wider">
        <span aria-hidden="true">{style.icon}</span>
        {style.label}
      </p>
      {children}
    </aside>
  );
}

const components: Components = {
  h2: ({ id, children }) => (
    <Heading level={2} id={id}>
      {children}
    </Heading>
  ),
  h3: ({ id, children }) => (
    <Heading level={3} id={id}>
      {children}
    </Heading>
  ),
  h4: ({ id, children }) => (
    <Heading level={4} id={id}>
      {children}
    </Heading>
  ),
  a: ({ href, children }) => <DocLink href={href}>{children}</DocLink>,
  table: ({ children }) => (
    <div className="not-prose my-6 overflow-x-auto rounded-xl border border-stone-700/70 bg-stone-950/40">
      <table className="doc-table w-full border-collapse text-left text-sm">{children}</table>
    </div>
  ),
  blockquote: (props) => {
    const kind = (props as Record<string, unknown>)['data-alert'] as AlertKind | undefined;
    return <Callout kind={kind ?? 'note'}>{props.children}</Callout>;
  },
  // Block code: <pre><code class="language-x">. The <pre> is drawn by `code` below.
  pre: ({ children }) => <>{children}</>,
  code: ({ className, children }) => {
    const text = String(children ?? '');
    const language = /language-(\w+)/.exec(className ?? '')?.[1];
    if (language === 'mermaid') return <Mermaid code={text.trimEnd()} />;
    if (language || text.includes('\n')) {
      return (
        <pre className="not-prose my-6 overflow-x-auto rounded-xl border border-stone-700/70 bg-stone-950 p-4 text-sm leading-relaxed text-stone-200">
          <code>{text.trimEnd()}</code>
        </pre>
      );
    }
    return <code className={className}>{children}</code>;
  },
};

export function Markdown({ children }: { children: string }) {
  return (
    <ReactMarkdown
      remarkPlugins={[remarkGfm]}
      rehypePlugins={[rehypeHeadingIds, rehypeAlerts]}
      components={components}
    >
      {children}
    </ReactMarkdown>
  );
}
