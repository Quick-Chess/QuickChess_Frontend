/**
 * The app's frame: the platform shells (Android back button, updates, Home Screen app, live
 * updates), the header and the page area. The screens themselves are in routes.tsx.
 */
import { useLocation } from 'react-router';
import { NativeAppShell } from './features/app-shell/index.ts';
import { AppUpdate } from './features/app-update/index.ts';
import { Header } from './features/auth/index.ts';
import { LiveUpdate } from './features/live-update/index.ts';
import { PwaShell } from './features/pwa/index.ts';
import { AppRoutes } from './routes.tsx';

export default function App() {
  // The docs (navigation, text and "On this page" side by side) and Insights use a wider page.
  const path = useLocation().pathname;
  const wide = path.startsWith('/docs') || path === '/insights';
  return (
    <div className="min-h-screen bg-stone-900 text-stone-100">
      <NativeAppShell />
      <AppUpdate />
      <PwaShell />
      <LiveUpdate />
      <Header />
      <main className={`mx-auto p-3 sm:p-6 ${wide ? 'max-w-7xl' : 'max-w-5xl'}`}>
        <AppRoutes />
      </main>
    </div>
  );
}
