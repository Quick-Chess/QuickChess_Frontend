/**
 * The in-app documentation (GitHub issue #52): /docs (overview) and /docs/:slug (one page),
 * rendered from the Markdown files in the repository's docs/ folder. Public: no login needed.
 *
 * Import only from here. `DocsPage` loads everything else on demand, so nothing in this module
 * may be imported statically by the rest of the app (it would end up in the main bundle).
 *
 *   model/registry.ts  the list of pages (Markdown imported as text), doc links → app addresses
 *   lib/               rehype plugins: heading ids (GitHub's), GitHub alerts ("> [!NOTE]")
 *   ui/                DocsRoute (navigation, search, overview, page, "On this page"),
 *                      Markdown (the renderer), Mermaid (diagrams, loaded only when a page has one)
 */
export { DocsPage } from './DocsPage.tsx';
