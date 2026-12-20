/**
 * The /docs and /docs/:slug routes. The documentation is its own bundle: `lazy()` downloads
 * the pages, the Markdown renderer and the texts only when a docs address is opened, so players
 * who never read the docs don't download them. (Mermaid is split off again, see ui/Mermaid.tsx.)
 */
import { lazy, Suspense } from 'react';

const DocsRoute = lazy(() => import('./ui/DocsRoute.tsx'));

export function DocsPage() {
  return (
    <Suspense fallback={<p className="text-stone-400">Loading documentation…</p>}>
      <DocsRoute />
    </Suspense>
  );
}
