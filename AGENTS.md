# AGENTS.md — QuickChess frontend

Context for anyone changing this repository: new contributors and AI coding assistants (Claude Code, Copilot, Cursor, Codex and others). Read this first; it links to the full docs instead of repeating them. The file-by-file reference is [docs/dev/codebase-map.md](docs/dev/codebase-map.md).

**Keep it current:** if a change makes anything here wrong (commands, folders, rules, flows), update this file in the same pull request.

## What this is

The web app of **QuickChess**: two people play a timed chess game in the browser through a shared link.

- **This repo:** a React single-page app built with Next.js as a **static export** (`dist/`, no Next.js server), served as static files. Today the whole app is one client-side page inside Next.js and React Router picks the screen. This stays (DECISIONS.md Step F29, #65): it is what works for the website, the Android app (Capacitor) and the iPhone app alike.
- **Backend:** [Quick-Chess/QuickChess_Backend](https://github.com/Quick-Chess/QuickChess_Backend): HTTP API + WebSocket. It is the only judge of moves, clocks and results. Its `AGENTS.md` describes the server side.
- **Production:** `https://chess.quadtekk.in` (static `dist/` on AWS Amplify); the API at `https://chess-api.quadtekk.in`. Deployed by the maintainers from `main`.
- **In progress:** the apps epic #64: the rest of the restructure (#45: lobby #49, history #50, live game #51, quality gates #53, Amplify docs #54); the Android app (#70) has only the Google Play release (#79) left; the mobile-first UI and Home Screen app (#66) are done. Also: better-auth sign-in (#123–#126, backend epic Quick-Chess/QuickChess_Backend#138), Play vs computer (#9), and security headers on the production site (#132). Check their status before large structural changes.

## Stack

React 19, Next.js 16.5.2 (static export, Turbopack; pinned exactly: 16.5.3's native binary is blocked by Windows Smart App Control), TypeScript 7 (`strict`), React Router 7 (library mode inside a data router), Tailwind CSS 4 (+ typography), chess.js (move hints and texts only), react-chessboard 5, react-markdown + remark-gfm + Mermaid (in-app docs), zod 4 (API, socket and settings checks), TanStack Query 5 (server data), Vitest 5 + React Testing Library + jsdom (Vitest still runs on Vite; Next.js isn't involved in tests), oxlint, Prettier.

## Commands

| Command                                     | What it does                                                                              |
| ------------------------------------------- | ----------------------------------------------------------------------------------------- |
| `npm ci`                                    | Install                                                                                   |
| `npm run dev`                               | Next.js dev server on http://localhost:5173; proxies `/api` to `localhost:3000`           |
| `npm test` / `npm test -- src/features/lob` | Vitest once; a path or `-t "name"` narrows it (`npm run test:watch` to watch)             |
| `npm run test:coverage`                     | Tests with coverage; `reports/index.html` (also on every PR and on GitHub Pages for main) |
| `npm run typecheck`                         | `next typegen && tsc --noEmit`                                                            |
| `npm run lint`                              | oxlint                                                                                    |
| `npm run format` / `format:check`           | Prettier                                                                                  |
| `npm run build` / `npm start`               | Type-check + static export to `dist/` / serve `dist/` locally on port 5173                |

There is no single `check` script: CI runs typecheck, lint, format check, tests and build separately.

**Setup:** start the backend (its README; port 3000, `CORS_ORIGINS=http://localhost:5173`), then `npm ci && npm run dev`. No `.env` needed in development. Production builds set `NEXT_PUBLIC_BACKEND_URL` (build time; see `.env.example`). In development the WebSocket connects straight to `ws://localhost:3000` (Next.js can't proxy WebSockets).

## Architecture in one screen

```
next.config.ts     static export to dist/, NEXT_PUBLIC_BACKEND_URL check, Markdown as text, dev /api proxy
src/app/           Next.js: layout.tsx (the HTML page) and [[...slug]]/ (every address → the client app)
src/ClientRoot.tsx createBrowserRouter with ONE catch-all route → <SessionProvider><App/>
                   (a data router only so the leave-game guard can use useBlocker); browser only
src/shared/config/ env.ts: build-time settings, checked with zod
src/shared/ui/     the UI kit: Button (+ buttonClassName for links), Dialog/AlertDialog, Alert, Card, Field/Input,
                   Badge, Spinner, PageHeader, cx (tailwind-merge); colours etc. are tokens in index.css @theme
src/App.tsx        the platform shells + Header (features/auth) + <AppRoutes>
src/routes.tsx     every screen by address (React Router <Routes>), each logged-in page in <RequireSession>
src/app/providers.tsx  TanStack Query provider (+ devtools in dev), wrapped around the router in ClientRoot
src/shared/api/    ALL backend HTTP access: ApiClient class (fetch, cookies, zod check, both error bodies), ApiError,
                   the app's instance (instance.ts), URLs (urls.ts), query client, session-rejected events
src/shared/lib/    errors.ts: toUserMessage(error), the ONE error → sentence mapping
src/entities/      game/ and player/: zod schemas (types via z.infer) for every API and socket shape;
                   gamesApi + gameKeys (query keys); game id helpers; the pure game logic (replay, move and
                   result texts, clock maths), GameBoard, the move strip and BotAvatar (the computer opponents' faces, #127), shared by the live game and history
src/features/admin/ the admin area (#153, backend #133): /admin (Overview), /admin/logs, /admin/users (ban, unban,
                   end sessions); lazy; GET /admin/session decides (403 NOT_AN_ADMIN → "This account isn't an admin").
                   Data in entities/admin (schemas, adminApi, useAdminSession: the header's Admin link)
src/shared/charts/ Recharts charts and figures shared by Insights and the admin area (ChartCard, TimeSeriesChart,
                   StatCard, formats); only from pages loaded on demand
src/features/auth/ who is logged in: Session = loading | unreachable | none | user, from the GET /me query
                   (authKeys.me); SessionProvider, RequireSession, the login, sign-up and verify-email screens, the Header; authApi
src/features/lobby/ the lobby: PlayCard (from features/play), CreateGameForm, JoinGameForm (opens the game page, which asks first), CurrentGame
src/features/spectate/ the Spectate list (#203, backend #243): /spectate, the lobby's SpectateCard
src/features/play/ Play (#202, backend #242): usePlay (POST /games/play → the game page) and the lobby's PlayCard; the
                   searching screen is in live-game/ui/Searching.tsx
src/features/game-history/  Past games (filter, pages, your record) and the replay, on TanStack Query
src/features/bot/  games against the computer (#9): the lobby card, the setup at /play/computer (the character picker, #127), starting a
                   game (useStartBotGame), the bot queries. The game itself is the live game (its bot
                   parts: live-game/ui/BotGameParts.tsx)
src/features/analysis/  analysing finished games on the device (#129; the screen /past-games/:id/analysis, #130,
                   lazy: review.ts classifies moves, useGameAnalysis runs every position, IndexedDB cache): Stockfish.js (WebAssembly,
                   public/engine/<version>/, GPLv3: THIRD_PARTY_NOTICES.md) in a Web Worker behind DeviceEngine;
                   loaded only through loadDeviceEngine() (dynamic import), never during a game
src/features/live-game/  the game page: GameSocketClient (the connection, no React), useGameSocket, useLiveGame
                   (the logic), the views, the leave guard
src/screens/       the routes not yet in a feature module (not found). Not `pages/`:
                   Next.js would treat that folder as its Pages Router.
src/features/docs/ in-app documentation at /docs, rendered from the Markdown files in docs/. Import only its
                   index.ts (DocsPage, lazy): anything else would pull the docs into the main bundle
src/shared/lib/platform.ts  isNativeApp / isAndroid / isStandalonePwa / isAndroidBrowser: branch on these
src/shared/native/ the ONLY Capacitor adapters (back button, app state, splash, external links); no-ops on the web
src/features/app-shell/ NativeAppShell: back button rules, exit hint, outside links in the browser (Android app)
capacitor.config.ts + android/  the Android app (web build bundled; docs/dev/android.md)
src/test/          fake backend (fetch), FakeWebSocket, sample data, renderApp
```

**Routes:** `/` login · `/signup` · `/verify-email` (#215) · `/lobby` · `/game/:gameId` · `/past-games` (`?result=&page=`) · `/past-games/:gameId` (replay) · `/past-games/:gameId/analysis` (#130, lazy) · `/games/:gameId/replay` (a public game, #182) · `/players/:username` (a profile, #182) · `/insights` (lazy) · `/admin`, `/admin/logs`, `/admin/users` (admins only, lazy, #153) · `/docs`, `/docs/:slug` (public, lazy-loaded) · anything else → not found.

## Key flows

- **Session:** the backend sets httpOnly cookies; the website never sees tokens. Every call uses `credentials: 'include'`. The **Android app** uses the same cookies (#136): its page runs on `https://chess.quadtekk.in`, the API's site; no tokens, no client header, no WebSocket tickets. Sign-in, sign-up and sign-out are better-auth's routes, `/api/auth/*` (FE #123, backend #131), through the same `ApiClient` (its error body has no `error` wrapper; `readErrorBody` reads both). A new account has no session until its email is verified (#215, backend #18): sign-up, or a login refused with `EMAIL_NOT_VERIFIED`, leads to `/verify-email` with the email in the router state; the right code logs the player in. The backend sends the codes; the page sends one only for **Resend code**. The backend renews a session as it is used: there is no renewal step, and any 401 → back to login. After login, a shared `/game/<id>` link is returned to (`useReturnTo`); otherwise the lobby, never straight into your own game: it is the highlighted card at the top of the lobby (`CurrentGame`, #163).
- **Lobby:** create a game (`POST /games`, color choice) or join by id or link (opens the game page: it asks, then joins with `join` on the WebSocket, backend #222); your current game (`GET /me/game`: one at most, backend #175) and the win/loss record. Creating or joining while you have a game: `409 GAME_IN_PROGRESS` → the popup that leads to your game (`GameInProgressDialog`, #163).
- **Game page:** `GamePage` reads the game first (`GET /games/:id`, backend #201) and acts on your role: a player → your game; a waiting public game → Join as player or Watch; a waiting private game → joined at once (idempotent); a public game being played → the read-only spectator view; `403 GAME_PRIVATE` → "This game is private"; `409 GAME_IN_PROGRESS` (you have a game: no watching either, backend #207) → `PlayingElsewhere` with the popup; any 404 → the join decides. `GameSession` owns the one connection and shows `LiveGame` (player) or `SpectatorGame`; a spectator who joins keeps the connection. `GAME_NOT_FOUND` (from the join, or `4404` from the socket) → opens the saved past game if there is one (`showNotLive`).
- **Live game** (`GameSocketClient`, as React state through `useGameSocket`): one connection per game at `/ws/games/<id>` (backend #86) → `authenticated` + `game_state` (full state; replaces the old) + `opponent_presence`, with nothing to send first → actions without a game id (`move`, `resign`, draw offers; in bot games `takeback` and `request_hint`, whose `hint` answer is shown only while the position is the one it was asked for, #128). Reconnects with backoff 1 s → 10 s. Close `4401` → login; `4409` (the session ended: signed out, ended by an admin, suspended) → login at once, never reconnects; with the reason "Signed in on another device" (one device per account, backend #163) the login screen says "You signed in on another device" (also on any `401 SIGNED_IN_ELSEWHERE`, #143). **Final codes** (no retry; board and game buttons locked): `4000` the game left server memory (finished → the result panel stays: **View board** opens `/past-games/<id>` from the database, **Back to lobby**; waiting → "This game was closed"), `4403` (someone else's private game, backend #201) → "This game is private", `4430` (too many spectators) → its message, `4431` (you have a game of your own, backend #207) → `PlayingElsewhere` and the popup, `4404` (no such game) → as a 404 on the join (the game's Past games page; not saved → "Game not found. Try refreshing the page.", no retry; backend #177), `4429` → "Too many actions or open tabs". A hidden page during an active game closes the socket (the server's 1-minute away rule applies). No rematch (backend #177): the server holds only waiting and active games.
- **Shown before the server confirms:** a move appears at once (`pending` in `useLiveGame`) and the board stays locked until the server answers. It is replaced by the server's position, or dropped by an error after it, a reconnect (the server's new state says whether it got the move) or 5 s without an answer ("Move not delivered. Try again.", #1). "After it" is by the socket's event numbers (`seq`), never `performance.now()`, which is coarse in some browsers.
- **Nothing before `authenticated`** (#141): the game page shows "Connecting to the game…" instead of the board until the server accepts the first connection; after a drop the board stays, locked, until it is accepted again. `GameSocketClient.send` refuses before it (`not-connected`), and the server ignores what arrives early.
- **Clocks:** the server sends time left; the page counts down from when the message arrived (`clock.ts`, `useNow`).

## Rules

- **Backend access only through `shared/api` (`apiClient`), with a zod schema for every answer.** Calls live in API modules (`entities/game` `gamesApi`, `features/auth` `authApi`). Never hard-code the backend URL. Keep the schemas in `src/entities/*/model` equal to the backend's types; change both in the same release (until #39 shares them). A response or socket message that doesn't match is reported and refused, never shown raw.
- **Server data through TanStack Query** for new code (query keys in the API module's `queryKeys.ts`). A 401 from any query or mutation logs the player out (`shared/api/sessionEvents.ts`).
- **The server decides.** Never apply results, clocks or game rules locally; chess.js is used only for move hints, the promotion chooser, the instant move preview and texts.
- **Errors:** the app rewrites a few backend `code`s as its own sentence, all in `toUserMessage` (`shared/lib/errors.ts`; `context: 'action'` for game actions), and otherwise shows the server's `message` (written for players). Branch on `code`, never on message text.
- **Components:** function components and hooks; new screens in a feature module (`src/features/<name>/`, imported only through its `index.ts`; #45); parts shared by several features go in `entities/` (game logic and its UI) or `shared/ui` (the UI kit). Build screens from the UI kit (`src/shared/ui`): no hand-styled buttons, dialogs, alerts or inputs in screens; use the design tokens (`bg-panel`, `text-accent-strong`, `rounded-control`, …) rather than raw stone/amber colours in new code; confirmations are an `AlertDialog`, never `window.confirm`. Usable on phones; accessible (labels, roles, keyboard, contrast).
- **TypeScript strict** (TypeScript 7 default): no `any`; avoid `as` where a real type works; imports keep the `.ts`/`.tsx` extension; `erasableSyntaxOnly` (no `enum`, no parameter properties).
- **Comments and docs:** plain English, explaining _why_. Update the README, `docs/` (player docs, shown at `/docs`) and `.env.example` in the same PR. Record design choices in [DECISIONS.md](DECISIONS.md) as the next `Step F<n>` (check the highest number: the file isn't in number order).
- **Android app:** don't import `@capacitor/*` outside `shared/native/` and `shared/lib/platform.ts`; every adapter must be a no-op on the website. **Never return or `await` a Capacitor plugin object** (e.g. from an `async` helper): plugins answer every property, `then` included, so the promise calls a native method that never answers and the app hangs (#93). Destructure it from the import and call its method at once; give native calls a time limit (`shared/lib/timeout.ts`). The web build runs inside the app on `https://chess.quadtekk.in` (Capacitor `server.hostname`, files from the APK; #136): the API's site, so the app signs in with the same cookies as the website (no tokens). Never fetch from `chess.quadtekk.in` in app code (Capacitor serves that address from the APK), and changing the hostname or scheme needs a new APK. The app's version reaches the server in the User-Agent (`QuickChessAndroid/<versionName>`). Native changes go in `android/` (committed); after a web change run `npm run android:sync`. **Live updates (#77)** ship web code to installed apps without an APK: when web code starts relying on a native change (a plugin added or updated, a permission, a native method), raise `android/native-level` by 1 in the same pull request, or apps with the old APK get code they can't run (`docs/dev/android-release.md`).
- **Secrets:** never commit `.env*` files. `NEXT_PUBLIC_` variables end up in the public bundle: never put secrets in them.

## Tests

- Vitest + React Testing Library in jsdom (`vitest.config.ts`, setup `src/test/setup.ts`). Tests sit next to the code (`*.test.ts(x)`), about 155 of them.
- `src/test/helpers.tsx`: `fakeBackend(handler)` replaces `fetch` and records requests; `useFakeWebSocket()` + `lastSocket()` give a `FakeWebSocket` to push server messages into; `renderApp(path)` renders the whole app (router + session) at an address; sample data (`ALICE`, `BOB`, `sampleGame`, `START_FEN`).
- Query what the user sees (roles, labels, text), not internals. No real backend or network.
- Every change needs tests; a bug fix starts with a failing test. Don't remove a test without a replacement.

## Gotchas

- `NEXT_PUBLIC_BACKEND_URL` is read at **build** time: changing it needs a rebuild. `VITE_BACKEND_URL` is still accepted for one release (deprecated).
- Static export: no server rendering, API routes, middleware or `next/image` optimisation. Code that touches `window`, `localStorage` or the WebSocket must only run in the browser (the app is loaded with `ssr: false`).
- `next dev` and `next build` must not rewrite `AGENTS.md`: `agentRules: false` in `next.config.ts` keeps them from adding their own sections.
- **Navigate only with React Router** (`Link`, `useNavigate`), never `next/link` or the `next/navigation` router: Capacitor serves the root `index.html` for every address, and only the React Router setup works there (DECISIONS.md F29). Don't add App Router pages for screens.
- In development the app calls `/api/...` (the Next.js dev server strips `/api`) and opens the WebSocket on `ws://localhost:3000`; in production it calls the backend domain without `/api`.
- The session cookies belong to the API domain; the frontend's own server never sees them.
- Game sound and vibration go through `shared/lib/feedback.ts` (#73), never `playSound` or a platform API directly. Browsers only allow sound after the first click or key press (`sounds.ts`); Sound (`quickchess.muted`) and Vibration (`quickchess.vibration`) are stored in `localStorage`.
- Files in `docs/*.md` are bundled into the app's `/docs` pages (listed in `src/features/docs/model/registry.ts`); developer-only docs go in `docs/dev/`, which isn't bundled.

## Workflow

1. Work starts from an **issue** (labels: one kind — `Bug`, `Enhancement`, `FeatureRequest`, `TechDebt`, `Documentation` — plus `module: …`). Priority, size and severity are board fields ([project board](https://github.com/orgs/Quick-Chess/projects/3)), not labels.
2. Branch `<type>/<issue>-<short-name>` from the latest `main` (`feat/`, `fix/`, `test/`, `docs/`, `ci/`, `chore/`).
3. Open a PR whose description says `Closes #N`. Assign the issue to yourself and set its Status to **In Code Review**.
4. Add the **`READY_FOR_REVIEW`** label: nothing runs before it. Then the 10 checks run: Ready for review, Linked issue, Issue assigned to PR author, Issue status: In Code Review, Type check (TypeScript), Lint (oxlint), Formatting (Prettier), Unit tests (Vitest), Production build, End-to-end (the Playwright suite in QuickChess_E2E). All 10 are required. After assigning or moving the issue, **re-run** the failed check.
5. A code reviewer approves (your own approval doesn't count; new commits dismiss approvals); the **author** squash-merges.

Full process: [CONTRIBUTING.md](CONTRIBUTING.md).

## Where to read more

| Need                                          | Read                                                                                                           |
| --------------------------------------------- | -------------------------------------------------------------------------------------------------------------- |
| Every file and what it exports                | [docs/dev/codebase-map.md](docs/dev/codebase-map.md)                                                           |
| HTTP API, WebSocket protocol, error codes     | the [backend's docs](https://github.com/Quick-Chess/QuickChess_Backend#documentation)                          |
| How each user action flows through the system | [docs/user-event-journey.md](docs/user-event-journey.md), [docs/events-reference.md](docs/events-reference.md) |
| Product requirements and roadmap              | [docs/prd.md](docs/prd.md)                                                                                     |
| Player-facing rules and guides                | [docs/game-rules.md](docs/game-rules.md), [docs/user-guide.md](docs/user-guide.md)                             |
| Why something is built the way it is          | [DECISIONS.md](DECISIONS.md)                                                                                   |
