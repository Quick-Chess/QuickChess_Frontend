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
import { lazy, Suspense } from 'react';
import { Route, Routes } from 'react-router';
import { LoginPage, RequireSession, SignupPage } from './features/auth/index.ts';
import { DocsPage } from './features/docs/index.ts';
import { DownloadPage } from './features/download/index.ts';
import { loadInsightsPage } from './features/insights/index.ts';
import { LobbyPage } from './features/lobby/index.ts';
import GamePage from './screens/GamePage.tsx';
import NotFoundPage from './screens/NotFoundPage.tsx';
import PastGamePage from './screens/PastGamePage.tsx';
import PastGamesPage from './screens/PastGamesPage.tsx';

// The charts library loads only when the page is opened.
const InsightsPage = lazy(loadInsightsPage);

/** Every screen, by address. Navigate only with React Router (AGENTS.md: Gotchas). */
export function AppRoutes() {
  return (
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
  );
}
