# AGENTS.md — QuickChess frontend

Context for anyone changing this repository: new contributors and AI coding assistants (Claude Code, Copilot, Cursor, Codex and others). Read this first; it links to the full docs instead of repeating them. The file-by-file reference is [docs/dev/codebase-map.md](docs/dev/codebase-map.md).

**Keep it current:** if a change makes anything here wrong (commands, folders, rules, flows), update this file in the same pull request.

## What this is

The web app of **QuickChess**: two people play a timed chess game in the browser through a shared link.

- **This repo:** a React single-page app (Vite), served as static files.
- **Backend:** [Quick-Chess/QuickChess_Backend](https://github.com/Quick-Chess/QuickChess_Backend): HTTP API + WebSocket. It is the only judge of moves, clocks and results. Its `AGENTS.md` describes the server side.
- **Production:** `https://chess.kajalcyclestores.com` (static `dist/` on nginx); the API at `https://chess-api.kajalcyclestores.com`. Deployed by the maintainers from `main`.
- **Planned:** a restructure to Next.js on AWS Amplify, with feature folders, zod models, service classes and TanStack Query (#45, sub-issues #46–#54), after the WebSocket change (#44). Check their status before large structural changes.

## Stack

React 19, TypeScript 7 (strict by default), Vite 8, React Router 7 (library mode inside a data router), Tailwind CSS 4 (+ typography), chess.js (move hints and texts only), react-chessboard 5, react-markdown + remark-gfm + Mermaid (in-app docs), Vitest 5 + React Testing Library + jsdom, oxlint, Prettier.

## Commands

| Command                                    | What it does                                                                      |
| ------------------------------------------ | --------------------------------------------------------------------------------- |
| `npm ci`                                   | Install                                                                           |
| `npm run dev`                              | Dev server on http://localhost:5173; proxies `/api` and `/ws` to `localhost:3000` |
| `npm test` / `npm test -- src/pages/Lobby` | Vitest once; a path or `-t "name"` narrows it (`npm run test:watch` to watch)     |
| `npm run typecheck`                        | `tsc -b`                                                                          |
| `npm run lint`                             | oxlint                                                                            |
| `npm run format` / `format:check`          | Prettier                                                                          |
| `npm run build` / `npm run preview`        | Type-check + production build to `dist/` / serve it locally                       |

There is no single `check` script: CI runs typecheck, lint, format check, tests and build separately.

**Setup:** start the backend (its README; port 3000, `CORS_ORIGINS=http://localhost:5173`), then `npm ci && npm run dev`. No `.env` needed in development. Production builds set `VITE_BACKEND_URL` (build time; see `.env.example`).

## Architecture in one screen

```
src/main.tsx       createBrowserRouter with ONE catch-all route → <SessionProvider><App/>
                   (a data router only so the leave-game guard can use useBlocker)
src/App.tsx        Header (Back button, QuickChess link, name, logout) + <Routes>, each page in <RequireSession>
src/api/           ALL backend access: backendUrl.ts (URLs), http.ts (fetch wrapper, ApiError, token renewal),
                   games.ts (game/past-game/stats calls, error texts), types.ts (hand copy of the backend's types)
src/session/       who is logged in: Session = loading | unreachable | none | user (from GET /me); RequireSession
src/pages/         one file per route, plus lobby sections (CurrentGames, YourRecord)
src/game/          useGameSocket (the live connection), GameBoard, clocks, texts, replay, sounds
src/game/live/     the live game screen (LiveGame) and its parts
src/components/    shared parts: forms, CreateGameForm, Confetti
src/docs/ + docs/  in-app documentation at /docs, rendered from the Markdown files in docs/
src/test/          fake backend (fetch), FakeWebSocket, sample data, renderApp
```

**Routes:** `/` login · `/signup` · `/lobby` · `/game/:gameId` · `/past-games` (`?result=&page=`) · `/past-games/:gameId` (replay) · `/docs`, `/docs/:slug` (public, lazy-loaded) · anything else → not found.

## Key flows

- **Session:** the backend sets httpOnly cookies; the app never sees tokens. Every call uses `credentials: 'include'`. On `401 TOKEN_EXPIRED`, `http.ts` calls `POST /auth/refresh` once (one renewal at a time in a tab, and across tabs with `navigator.locks`) and retries. A rejected session → back to login. After login, only a shared `/game/<id>` link is returned to (`useReturnTo`); otherwise the lobby.
- **Lobby:** create a game (`POST /games`, color choice) or join by id or link (`POST /games/:id/join`, then navigate); current games and the win/loss record.
- **Game page:** `GamePage` joins over HTTP (idempotent), then renders `LiveGame`. `GAME_NOT_FOUND` (from the join, or `4404` from the socket) → opens the saved past game if there is one (`showNotLive`).
- **Live game** (`useGameSocket`): one connection per game at `/ws/games/<id>` (backend #86) → `authenticated` + `game_state` (full state; replaces the old) + `opponent_presence`, with nothing to send first → actions without a game id (`move`, `resign`, draw and rematch offers). Reconnects with backoff 1 s → 10 s. Close `4401` → login; `4409` → renew the session, reconnect. **Final codes** (no retry; board and game buttons locked): `4000` the game left server memory (finished → "View in past games"; waiting → "This game was closed"), `4404` → as a 404 on the join, `4403` → "not a player", `4429` → "Too many actions or open tabs". A hidden page during an active game closes the socket (the server's 1-minute away rule applies). Rematch accepted → navigate to `nextGameId`.
- **Shown before the server confirms:** a move appears at once (`pending` in `LiveGame`) and is replaced by the server's position, or dropped on an error. A move lost with the connection can stay shown (#56).
- **Clocks:** the server sends time left; the page counts down from when the message arrived (`clock.ts`, `useNow`).

## Rules

- **Backend access only through `src/api/`.** Never hard-code the backend URL. Keep `src/api/types.ts` equal to the backend's types; change both in the same release (until #39 shares them).
- **The server decides.** Never apply results, clocks or game rules locally; chess.js is used only for move hints, the promotion chooser, the instant move preview and texts.
- **Errors:** the app rewrites a few backend `code`s as its own sentence (`gameErrorMessage`, `actionErrorText`) and otherwise shows the server's `message` (written for players). Branch on `code`, never on message text.
- **Components:** function components and hooks; pages in `src/pages/`, the live game in `src/game/`, shared parts in `src/components/`. Tailwind classes; usable on phones; accessible (labels, roles, keyboard, contrast).
- **TypeScript strict** (TypeScript 7 default): no `any`; avoid `as` where a real type works; imports keep the `.ts`/`.tsx` extension; `erasableSyntaxOnly` (no `enum`, no parameter properties).
- **Comments and docs:** plain English, explaining _why_. Update the README, `docs/` (player docs, shown at `/docs`) and `.env.example` in the same PR. Record design choices in [DECISIONS.md](DECISIONS.md) as the next `Step F<n>` (check the highest number: the file isn't in number order).
- **Secrets:** never commit `.env*` files. `VITE_` variables end up in the public bundle: never put secrets in them.

## Tests

- Vitest + React Testing Library in jsdom (`vite.config.ts` `test`, setup `src/test/setup.ts`). Tests sit next to the code (`*.test.ts(x)`), about 135 of them.
- `src/test/helpers.tsx`: `fakeBackend(handler)` replaces `fetch` and records requests; `useFakeWebSocket()` + `lastSocket()` give a `FakeWebSocket` to push server messages into; `renderApp(path)` renders the whole app (router + session) at an address; sample data (`ALICE`, `BOB`, `sampleGame`, `START_FEN`).
- Query what the user sees (roles, labels, text), not internals. No real backend or network.
- Every change needs tests; a bug fix starts with a failing test. Don't remove a test without a replacement.

## Gotchas

- `VITE_BACKEND_URL` is read at **build** time: changing it needs a rebuild.
- In development the app calls `/api/...` (the proxy strips `/api`); in production it calls the backend domain without `/api`.
- The session cookies belong to the API domain; the frontend's own server never sees them.
- Browsers only allow sound after the first click or key press (`sounds.ts`); mute is stored in `localStorage` (`quickchess.muted`).
- Files in `docs/*.md` are bundled into the app's `/docs` pages (listed in `src/docs/registry.ts`); developer-only docs go in `docs/dev/`, which isn't bundled.

## Workflow

1. Work starts from an **issue** (labels: one kind — `Bug`, `Enhancement`, `FeatureRequest`, `TechDebt`, `Documentation` — plus `module: …`). Priority, size and severity are board fields ([project board](https://github.com/orgs/Quick-Chess/projects/3)), not labels.
2. Branch `<type>/<issue>-<short-name>` from the latest `main` (`feat/`, `fix/`, `test/`, `docs/`, `ci/`, `chore/`).
3. Open a PR whose description says `Closes #N`. Assign the issue to yourself and set its Status to **In Code Review**.
4. Add the **`READY_FOR_REVIEW`** label: nothing runs before it. Then the 9 required checks run: Ready for review, Linked issue, Issue assigned to PR author, Issue status: In Code Review, Type check (TypeScript), Lint (oxlint), Formatting (Prettier), Unit tests (Vitest), Production build. After assigning or moving the issue, **re-run** the failed check.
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
