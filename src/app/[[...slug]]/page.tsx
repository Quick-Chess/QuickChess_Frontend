/**
 * Every address (/, /lobby, /game/<id>, /docs/…) renders the same client-side app; React Router
 * inside it picks the screen. Routing decisions: DECISIONS.md (#65).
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
