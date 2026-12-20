/**
 * Every address (/, /lobby, /game/<id>, /docs/…) renders the same client-side app for now; React
 * Router inside it picks the page. This is Next.js's incremental migration path from a Vite app:
 * later sub-issues of #45 move the pages into the App Router one by one.
 *
 * With the static export, only the root is generated as a file (dist/index.html); the static
 * host serves it for every other address (nginx: try_files … /index.html).
 */
import { ClientApp } from './ClientApp.tsx';

export function generateStaticParams() {
  return [{ slug: [''] }];
}

export default function Page() {
  return <ClientApp />;
}
