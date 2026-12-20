import { lazy, Suspense } from 'react';
import { Link, Route, Routes, useLocation, useNavigate } from 'react-router';
import { AppVersion, NativeAppShell } from './features/app-shell/index.ts';
import { AppUpdate, updater } from './features/app-update/index.ts';
import { DownloadPage, GetTheAppLink } from './features/download/index.ts';
import { PwaShell } from './features/pwa/index.ts';
import { LiveUpdate } from './features/live-update/index.ts';
import { DocsPage } from './features/docs/index.ts';
import { loadInsightsPage } from './features/insights/index.ts';
import GamePage from './screens/GamePage.tsx';
import LobbyPage from './screens/LobbyPage.tsx';
import LoginPage from './screens/LoginPage.tsx';
import NotFoundPage from './screens/NotFoundPage.tsx';
import PastGamePage from './screens/PastGamePage.tsx';
import PastGamesPage from './screens/PastGamesPage.tsx';
import SignupPage from './screens/SignupPage.tsx';
import { RequireSession } from './session/RequireSession.tsx';
import { displayName, useSession } from './session/session.ts';
import { Button } from './shared/ui/index.ts';

/**
 * Screens:
 *   /              log in, link to sign-up                    (logged in → /lobby)
 *   /signup        sign-up form                               (logged in → /lobby)
 *   /lobby         create or join a game                      (needs a login)
 *   /game/:gameId  the game                                   (needs a login)
 *   /past-games    your finished games, filter + pages        (needs a login)
 *   /past-games/:gameId  replay of one finished game          (needs a login)
 *   /insights      how QuickChess is doing (charts)           (needs a login)
 *   /download      get the Android app / iPhone Home Screen   (anyone)
 *   /docs          documentation overview                     (anyone)
 *   /docs/:slug    one documentation page                     (anyone)
 */
// The charts library loads only when the page is opened.
const InsightsPage = lazy(loadInsightsPage);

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
        <Routes>
          <Route path="/" element={<LoginPage />} />
          <Route path="/signup" element={<SignupPage />} />
          <Route
            path="/lobby"
            element={
              <RequireSession>
                <LobbyPage />
              </RequireSession>
            }
          />
          <Route
            path="/game/:gameId"
            element={
              <RequireSession>
                <GamePage />
              </RequireSession>
            }
          />
          <Route
            path="/past-games"
            element={
              <RequireSession>
                <PastGamesPage />
              </RequireSession>
            }
          />
          <Route
            path="/past-games/:gameId"
            element={
              <RequireSession>
                <PastGamePage />
              </RequireSession>
            }
          />
          <Route
            path="/insights"
            element={
              <RequireSession>
                <Suspense fallback={<p className="text-ink-subtle">Loading the insights…</p>}>
                  <InsightsPage />
                </Suspense>
              </RequireSession>
            }
          />
          <Route path="/download" element={<DownloadPage />} />
          <Route path="/docs" element={<DocsPage />} />
          <Route path="/docs/:slug" element={<DocsPage />} />
          <Route path="*" element={<NotFoundPage />} />
        </Routes>
      </main>
    </div>
  );
}

function Header() {
  const { session, logout } = useSession();
  const navigate = useNavigate();
  const location = useLocation();
  const name = displayName(session);

  // Logging out on purpose starts fresh: go to the login screen WITHOUT remembering the current
  // page, so the next login lands in the lobby (not back in an old game).
  function onLogout() {
    logout();
    navigate('/', { replace: true });
  }

  // The lobby is the home page. Logged out, "/" shows the login screen instead.
  const home = name ? '/lobby' : '/';
  const showBack = Boolean(name) && location.pathname !== '/lobby';

  // Back = the previous page in this app. Opened straight from a link (nothing before it in
  // this tab's history), there is no previous page, so it goes home.
  function onBack() {
    if (location.key === 'default') navigate(home);
    else navigate(-1);
  }

  return (
    <header className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 border-b border-stone-700 px-3 py-2 sm:px-6 sm:py-3">
      <div className="flex items-center gap-3">
        {showBack && (
          <Button
            variant="ghost"
            size="sm"
            onClick={onBack}
            aria-label="Back"
            title="Back"
            className="px-2 text-lg leading-none"
          >
            ←
          </Button>
        )}
        <Link to={home} className="flex items-center gap-2 text-xl font-bold tracking-tight">
          <img src="/favicon.svg" alt="" width={28} height={28} className="h-7 w-7" />
          QuickChess
        </Link>
        <AppVersion onCheck={() => void updater.check({ byHand: true })} />
      </div>
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm sm:gap-x-4">
        {name && (
          <>
            <Link to="/lobby" className="text-stone-300 hover:text-amber-300">
              Lobby
            </Link>
            <Link to="/past-games" className="text-stone-300 hover:text-amber-300">
              Past games
            </Link>
            <Link to="/insights" className="text-stone-300 hover:text-amber-300">
              Insights
            </Link>
            <GetTheAppLink className="text-stone-300 hover:text-amber-300" />
          </>
        )}
        {/* For everyone, logged in or not: the docs are public. */}
        <Link to="/docs" className="text-stone-300 hover:text-amber-300">
          Docs
        </Link>
        {name && (
          <>
            {/* Phones: the name is in the lobby; the header keeps room for the links. */}
            <span className="hidden sm:inline">{name}</span>
            <Button size="sm" onClick={onLogout}>
              Log out
            </Button>
          </>
        )}
      </div>
    </header>
  );
}
