/**
 * Screens:
 *   /              log in, link to sign-up                    (logged in → /lobby)
 *   /signup        sign-up form                               (logged in → /lobby)
 *   /verify-email  enter the code sent to a new account (#215)  (logged in → /lobby)
 *   /lobby         create or join a game                      (needs a login)
 *   /play/computer the bot setup: level, colour, Advanced     (needs a login)
 *   /game/:gameId  the game                                   (needs a login)
 *   /past-games    your finished games, filter + pages        (needs a login)
 *   /past-games/:gameId  replay of one finished game          (needs a login)
 *   /past-games/:gameId/analysis  its analysis on the device  (needs a login; #130)
 *   /games/:gameId/replay  a public game's replay (#182)      (needs a login)
 *   /players/:username     a player's profile (#182)          (needs a login)
 *   /insights      how QuickChess is doing (charts)           (needs a login)
 *   /admin/*       the admin area: Overview, logs, users      (needs an admin; #153)
 *   /download      get the Android app / iPhone Home Screen   (anyone)
 *   /docs          documentation overview                     (anyone)
 *   /docs/:slug    one documentation page                     (anyone)
 */
import { lazy, Suspense } from 'react';
import { Route, Routes } from 'react-router';
import { loadAdminArea } from './features/admin/index.ts';
import { LoginPage, RequireSession, SignupPage, VerifyEmailPage } from './features/auth/index.ts';
import { loadAnalysisPage } from './features/analysis/index.ts';
import { BotSetupPage } from './features/bot/index.ts';
import { SpectatePage } from './features/spectate/index.ts';
import { PastGameRoute, PastGamesPage } from './features/game-history/index.ts';
import { DocsPage } from './features/docs/index.ts';
import { DownloadPage } from './features/download/index.ts';
import { loadInsightsPage } from './features/insights/index.ts';
import { GameRoute } from './features/live-game/index.ts';
import { LobbyPage } from './features/lobby/index.ts';
import { PlayerProfileRoute, PublicReplayRoute } from './features/public-games/index.ts';
import NotFoundPage from './screens/NotFoundPage.tsx';

// The charts library loads only when the page is opened.
const InsightsPage = lazy(loadInsightsPage);
// The analysis screen and its engine load only when a game is analysed (#129, #130).
const AnalysisPage = lazy(loadAnalysisPage);
// The admin area (#153) loads only when an admin opens it.
const AdminArea = lazy(loadAdminArea);

/** Every screen, by address. Navigate only with React Router (AGENTS.md: Gotchas). */
export function AppRoutes() {
  return (
    <Routes>
      <Route path="/" element={<LoginPage />} />
      <Route path="/signup" element={<SignupPage />} />
      <Route path="/verify-email" element={<VerifyEmailPage />} />
      <Route
        path="/lobby"
        element={
          <RequireSession>
            <LobbyPage />
          </RequireSession>
        }
      />
      <Route
        path="/play/computer"
        element={
          <RequireSession>
            <BotSetupPage />
          </RequireSession>
        }
      />
      <Route
        path="/spectate"
        element={
          <RequireSession>
            <SpectatePage />
          </RequireSession>
        }
      />
      <Route
        path="/game/:gameId"
        element={
          <RequireSession>
            <GameRoute />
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
            <PastGameRoute />
          </RequireSession>
        }
      />
      <Route
        path="/past-games/:gameId/analysis"
        element={
          <RequireSession>
            <Suspense fallback={<p className="text-ink-subtle">Opening the analysis…</p>}>
              <AnalysisPage />
            </Suspense>
          </RequireSession>
        }
      />
      <Route
        path="/games/:gameId/replay"
        element={
          <RequireSession>
            <PublicReplayRoute />
          </RequireSession>
        }
      />
      <Route
        path="/players/:username"
        element={
          <RequireSession>
            <PlayerProfileRoute />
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
      <Route
        path="/admin/*"
        element={
          <RequireSession>
            <Suspense fallback={<p className="text-ink-subtle">Opening the admin area…</p>}>
              <AdminArea />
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
