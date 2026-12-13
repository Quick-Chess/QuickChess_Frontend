# QuickChess — frontend

The web app for QuickChess: React + TypeScript, built with Vite. It talks to the QuickChess
backend (`../QuickChess_Backend`) over HTTP and a WebSocket.

Design decisions and their reasons are in [DECISIONS.md](DECISIONS.md).

## Screens

| Path                  | Screen                                                      | Who                          |
| --------------------- | ----------------------------------------------------------- | ---------------------------- |
| `/`                   | Log in, link to sign-up                                     | not logged in (else → lobby) |
| `/signup`             | Sign-up form (username, email, password ×2)                 | not logged in (else → lobby) |
| `/lobby`              | Create or join a game, your current games                   | logged in (else → `/`)       |
| `/game/:gameId`       | The game: board, clocks, draw, resign, rematch              | logged in (else → `/`)       |
| `/past-games`         | Your finished games: record, filter (won/lost/drawn), pages | logged in (else → `/`)       |
| `/past-games/:gameId` | Replay of one finished game                                 | logged in (else → `/`)       |

Opening a game link without being logged in shows the login screen first (or sign-up); after
that you join that game. Any other page lands in the lobby after logging in. If the server
can't be reached when the page opens, it says so and offers "Try again".

## Running locally

Two terminals:

```sh
# 1. backend (port 3000)
cd ../QuickChess_Backend
npm run dev

# 2. frontend (port 5173)
npm install   # first time only
npm run dev
```

Open http://localhost:5173. Accounts you create are saved by the backend in its database.

## How the frontend reaches the backend

One build-time setting, `VITE_BACKEND_URL` (see `.env.example` and `src/api/backendUrl.ts`).

**Development (unset):** the browser only talks to the Vite dev server, which forwards backend
calls (`server.proxy` in `vite.config.ts`):

| The page calls  | Forwarded to                   | Note                      |
| --------------- | ------------------------------ | ------------------------- |
| `/api/<path>`   | `http://localhost:3000/<path>` | `/api` is removed         |
| `/ws`           | `ws://localhost:3000/ws`       | WebSocket                 |
| everything else | the React app (`index.html`)   | so `/game/ABCD1234` works |

**Production (set):** the backend has its own domain and the page calls it directly:

```
VITE_BACKEND_URL=https://chess-api.example.com
  HTTP:      https://chess-api.example.com/<path>   (no /api prefix)
  WebSocket: wss://chess-api.example.com/ws
```

Set it before `npm run build` (in `.env.production`, or on the command line): Vite writes it
into the built files.

**Who you are:** the backend keeps the login tokens in httpOnly cookies that page code
can't read; every call is made with `credentials: 'include'`, so the browser sends it, also to
another domain. One player per browser (all tabs share the cookie): to play yourself, use a
private window or a second browser. The backend must allow the frontend's domain:
`CORS_ORIGINS=https://chess.example.com` in its settings. The site serving `dist/` must answer
unknown paths with `index.html`, so links like `/game/ABCD1234` work.

## Scripts

| Command             | What it does                               |
| ------------------- | ------------------------------------------ |
| `npm run dev`       | Dev server with hot reload on port 5173    |
| `npm run build`     | Type-check, then build to `dist/`          |
| `npm run preview`   | Serve the built `dist/` locally            |
| `npm test`          | Tests (Vitest; no backend needed)          |
| `npm run typecheck` | TypeScript only                            |
| `npm run lint`      | oxlint                                     |
| `npm run format`    | Prettier (write); `format:check` to verify |

## Folder map

```
src/
  main.tsx          entry: React root + router
  App.tsx           header and routes (see Screens)
  index.css         Tailwind
  api/types.ts      backend types, COPIED from the backend (keep in sync by hand)
  api/backendUrl.ts where the backend is (VITE_BACKEND_URL or the dev proxy)
  api/http.ts       api(): calls the backend with the session cookies, renews the session,
                    turns backend errors into ApiError
  api/games.ts      create, join, cancel, past games; extractGameId (ID from a pasted link)
  session/          who is playing (user / nobody / server unreachable): SessionProvider,
                    useSession(), RequireSession (sends visitors without a session to login)
  components/       form building blocks, the New game form, confetti
  game/             useGameSocket (live connection), GameBoard, replay, clock, sounds, texts
  game/live/        the live game screen: LiveGame and its parts (player bars, controls, …)
  pages/            Login, Signup, Lobby (+ CurrentGames, YourRecord), Game, PastGames,
                    PastGame (replay), NotFound
  test/             test helpers: fake backend and fake WebSocket
```
