# QuickChess — Frontend

[![Main build](https://github.com/Quick-Chess/QuickChess_Frontend/actions/workflows/main-build.yml/badge.svg)](https://github.com/Quick-Chess/QuickChess_Frontend/actions/workflows/main-build.yml)
[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](LICENSE)
![React 19](https://img.shields.io/badge/React-19-61dafb)
![Next.js](https://img.shields.io/badge/Next.js-16-000000)

**QuickChess** is a real-time online chess game. Create a game, share the link, and play a timed game against a friend in the browser, with moves, clocks, draw offers and rematches synced instantly.

This repository is the **web app** (React + TypeScript, built with Next.js as static files). It talks to the game server in [QuickChess_Backend](https://github.com/Quick-Chess/QuickChess_Backend) over HTTP and a WebSocket.

|                       | URL                                                                                                                                                                                         |
| --------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 🎮 **Play**           | https://chess.quadtekk.in                                                                                                                                                                   |
| 📖 **In-app docs**    | https://chess.quadtekk.in/docs                                                                                                                                                              |
| 🔌 **Backend API**    | https://chess-api.quadtekk.in                                                                                                                                                               |
| 🧪 **Test reports**   | [Backend](https://quick-chess.github.io/QuickChess_Backend/) · [Frontend](https://quick-chess.github.io/QuickChess_Frontend/) · [End-to-end](https://quick-chess.github.io/QuickChess_E2E/) |
| 🗂️ **Issues & board** | [Issues](https://github.com/Quick-Chess/QuickChess_Frontend/issues) · [Project board](https://github.com/orgs/Quick-Chess/projects/3)                                                       |

---

## Table of contents

- [Features](#features)
- [Tech stack](#tech-stack)
- [How it fits together](#how-it-fits-together)
- [Getting started](#getting-started)
- [Environment variables](#environment-variables)
- [Testing](#testing)
- [npm scripts](#npm-scripts)
- [Project structure](#project-structure)
- [Documentation](#documentation)
- [Deployment](#deployment)
- [Continuous integration](#continuous-integration)
- [Contributing](#contributing)
- [Security](#security)
- [License](#license)

---

## Features

| Path                   | Screen                                               | Who                                        |
| ---------------------- | ---------------------------------------------------- | ------------------------------------------ |
| `/`                    | Log in, link to sign-up                              | Visitors (logged-in users go to the lobby) |
| `/signup`              | Sign-up: username, email, password                   | Visitors                                   |
| `/lobby`               | Create or join a game; your current games and record | Logged in                                  |
| `/game/:gameId`        | The live game: board, clocks, draw, resign, rematch  | Logged in                                  |
| `/past-games`          | Finished games: win/loss/draw filter, pages          | Logged in                                  |
| `/past-games/:gameId`  | Move-by-move replay of a finished game               | Logged in                                  |
| `/docs`, `/docs/:slug` | Player guides, rules, FAQ (from [`docs/`](docs/))    | Everyone                                   |

- **Game links work while logged out.** Opening a game link shows the login screen first, then joins the game.
- **The server holds the truth.** The board updates only when the server confirms a move.
- **Reconnects are automatic.** A refresh or lost connection resumes the game where it was.

## Tech stack

- **UI:** React 19, React Router 7, Tailwind CSS 4
- **Chess board:** [react-chessboard](https://github.com/Clariity/react-chessboard), with [chess.js](https://github.com/jhlywa/chess.js) in the browser for legal-move hints, move text and replays (the server still decides)
- **Build:** Next.js 16 (static export), TypeScript 7 (strict)
- **Quality:** Vitest + React Testing Library (jsdom), oxlint, Prettier, GitHub Actions

## How it fits together

```
 Browser ──HTTPS──▶ chess.quadtekk.in         this app (static files on AWS Amplify)
    │
    └──HTTPS / WSS──▶ chess-api.quadtekk.in   QuickChess_Backend (Node.js) ──▶ PostgreSQL
```

- **In development**, the browser calls the Next.js dev server, which forwards backend calls to `localhost:3000`; the game's WebSocket connects to `localhost:3000` directly (see [Environment variables](#environment-variables)).
- **In production**, the app calls the backend's own domain directly.
- Design decisions and their reasons are in [DECISIONS.md](DECISIONS.md).

---

## Getting started

### Prerequisites

| Tool                                                                    | Version                                            |
| ----------------------------------------------------------------------- | -------------------------------------------------- |
| [Node.js](https://nodejs.org)                                           | 22 or newer (24 recommended; CI uses 24)           |
| [Git](https://git-scm.com)                                              | any recent                                         |
| [QuickChess_Backend](https://github.com/Quick-Chess/QuickChess_Backend) | running locally, to play (the tests don't need it) |

### 1. Get the code

Contributors outside the team: **fork** the repository on GitHub first, then clone your fork. Members of the developers and code_reviewers teams can clone directly.

```bash
git clone https://github.com/Quick-Chess/QuickChess_Frontend.git
cd QuickChess_Frontend
npm ci
```

### 2. Start the backend

Follow the [backend's Getting started](https://github.com/Quick-Chess/QuickChess_Backend#getting-started). It runs on http://localhost:3000, and its `CORS_ORIGINS` must include `http://localhost:5173` (the default in its `.env.example`).

### 3. Start the app

```bash
npm run dev          # http://localhost:5173, hot reload
```

Open http://localhost:5173, sign up, and create a game.

- **No `.env` is needed for development.**
- **Two players on one computer:** each browser holds one login, so use a normal and a private window, or two browsers.

### Troubleshooting

| Problem                                     | Fix                                                                                                                                   |
| ------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------- |
| "Cannot reach the server" on page load      | The backend isn't running on port 3000. Start it with `npm run dev` in the backend folder.                                            |
| `403 FORBIDDEN_ORIGIN` when creating a game | Add `http://localhost:5173` to the backend's `CORS_ORIGINS` and restart it.                                                           |
| Logged out right after logging in           | Use `http://localhost:5173`, not a LAN IP. The session cookie is `Secure`, and browsers only allow that over HTTPS or on `localhost`. |
| Port 5173 already in use                    | Stop the other process, or run `npx next dev -p 5174` and add that origin to the backend's `CORS_ORIGINS`.                            |

---

## Environment variables

There's one **build-time** setting, documented in [`.env.example`](.env.example) and read in [`src/shared/api/urls.ts`](src/shared/api/urls.ts):

| Variable                  | Development | Production                      |
| ------------------------- | ----------- | ------------------------------- |
| `NEXT_PUBLIC_BACKEND_URL` | **unset**   | `https://chess-api.quadtekk.in` |

`VITE_BACKEND_URL`, the old name, is still accepted for one release; rename it.

**Unset (development):** HTTP calls go to the page's own address, and the Next.js dev server (`rewrites` in [`next.config.ts`](next.config.ts)) forwards them. Next.js can't forward WebSockets, so the game's connection goes to the backend directly:

| The page calls | Forwarded to                                    |
| -------------- | ----------------------------------------------- |
| `/api/<path>`  | `http://localhost:3000/<path>` (`/api` removed) |
| WebSocket      | `ws://localhost:3000/ws/games/<id>` (direct)    |

**Set (production):** HTTP calls go to `<NEXT_PUBLIC_BACKEND_URL>/<path>` (no `/api` prefix), and the WebSocket to `wss://<host>/ws/games/<id>` (one connection per game).

**Rules for this variable:**

- **It's baked into the build.** Next.js writes it into the files at `npm run build`, so set it before building, in `.env.production` or on the command line:

  ```bash
  NEXT_PUBLIC_BACKEND_URL=https://chess-api.quadtekk.in npm run build
  ```

- **It's checked.** A value that isn't an `http(s)://` address fails the build; a production build without it prints a warning.
- **It's public.** Every `NEXT_PUBLIC_` variable ends up in the browser, so never put secrets in one.
- **`.env` files aren't committed**; `.env*` is in `.gitignore`, except `.env.example`.

**How login works across domains:**

- The backend keeps the login in httpOnly cookies.
- Every request is made with `credentials: 'include'`, so the browser sends the cookies to the API's domain too.
- The backend must list this app's origin in its `CORS_ORIGINS`.

---

## Testing

```bash
npm test             # all tests once (Vitest + React Testing Library, jsdom)
npm run test:watch   # re-run on file changes
npm run test:coverage  # with coverage + HTML reports: open reports/index.html
```

- **No backend needed:** tests use a fake backend and a fake WebSocket ([`src/test/helpers.tsx`](src/test/helpers.tsx)), so they run without the server.
- **Where tests go:** next to the code they test (`Something.test.tsx`).
- **Every change needs tests.** A bug fix starts with a test that fails without it, and existing tests aren't removed without a replacement.

**Before pushing, run what CI runs:**

```bash
npm run typecheck && npm run lint && npm run format:check && npm test && npm run build
```

## npm scripts

| Command                           | What it does                                    |
| --------------------------------- | ----------------------------------------------- |
| `npm run dev`                     | Dev server with hot reload on port 5173         |
| `npm run build`                   | Type-check, then build to `dist/`               |
| `npm start`                       | Serve the built `dist/` on port 5173            |
| `npm test` / `test:watch`         | Run the tests / re-run on changes               |
| `npm run test:coverage`           | Tests with coverage; HTML reports in `reports/` |
| `npm run typecheck`               | TypeScript only                                 |
| `npm run lint`                    | oxlint                                          |
| `npm run format` / `format:check` | Prettier: write / check only                    |
| `npm run android:sync`            | Build, then copy into the Android app           |
| `npm run android:open`            | Open `android/` in Android Studio               |

## Project structure

```
src/
  app/                Next.js entry: the HTML page and one catch-all page that loads the app
  ClientRoot.tsx      The client-side app: providers, router and session
  App.tsx             Header and routes
  session/            Who is logged in: SessionProvider, useSession(), RequireSession
  game/               Live connection (useGameSocket), board, clocks, sounds, replay
  game/live/          The live game screen and its parts
  screens/            Login, Signup, Lobby, Game, Past games, Replay, Not found
  shared/api/         Backend access: ApiClient, URLs, TanStack Query client
  shared/lib/         Error texts for players (toUserMessage)
  shared/config/      Build-time settings (env.ts)
  entities/           Games and players: zod schemas (the API shapes), gamesApi, query keys
  features/auth/      authApi
  shared/ui/          The UI kit: buttons, dialogs, alerts, cards, inputs, badges, spinner
  components/         Login/sign-up frame, New game form, confetti
  features/docs/      The in-app /docs pages (render the Markdown in docs/), loaded on demand
  features/app-shell/ The Android app's back button, launch screen and outside links
  shared/native/      Capacitor adapters (the only code that talks to the Android app)
  test/               Test setup, fake backend, fake WebSocket
docs/                 Player and team documentation (also shown in the app at /docs)
public/               Static files copied as-is into the build
android/              The Android app (Capacitor); see docs/dev/android.md
capacitor.config.ts   App id, name, launch screen and system bars of the Android app
```

**Keep the schemas in `src/entities/*/model/` in sync with the backend.** They mirror the backend's types, and every answer is checked against them, so an out-of-date schema shows up as an "unexpected answer" error in the browser console. When the backend's API changes, update them in the same change.

## Documentation

| Document                                                                                                       | Contents                                                                               |
| -------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------- |
| [docs/getting-started.md](docs/getting-started.md)                                                             | Play your first game                                                                   |
| [docs/user-guide.md](docs/user-guide.md)                                                                       | Every screen and button                                                                |
| [docs/game-rules.md](docs/game-rules.md)                                                                       | Clocks, draws, how games end                                                           |
| [docs/faq.md](docs/faq.md)                                                                                     | Common problems                                                                        |
| [docs/privacy-and-data.md](docs/privacy-and-data.md)                                                           | What is stored and why                                                                 |
| [docs/prd.md](docs/prd.md)                                                                                     | Product requirements and roadmap                                                       |
| [docs/user-event-journey.md](docs/user-event-journey.md), [docs/events-reference.md](docs/events-reference.md) | How each user action flows through the system                                          |
| [docs/issues.md](docs/issues.md)                                                                               | Known issues                                                                           |
| [AGENTS.md](AGENTS.md)                                                                                         | Short project context for contributors and AI coding assistants (`CLAUDE.md` loads it) |
| [docs/dev/codebase-map.md](docs/dev/codebase-map.md)                                                           | Every source file and what it exports; state, error texts, tests, build and CI         |
| [DECISIONS.md](DECISIONS.md)                                                                                   | Why things are built the way they are                                                  |
| [CONTRIBUTING.md](CONTRIBUTING.md)                                                                             | How to contribute                                                                      |

The player docs are also published inside the app at [/docs](https://chess.quadtekk.in/docs). A new page in `docs/` must be registered in [`src/features/docs/model/registry.ts`](src/features/docs/model/registry.ts).

For the API and WebSocket protocol, see the [backend's documentation](https://github.com/Quick-Chess/QuickChess_Backend#documentation).

---

## Android app

The Android app bundles this website's build in a [Capacitor](https://capacitorjs.com) shell. Test builds (**QuickChess Dev**) are published on every change to `main`:
**[download the debug APK](https://github.com/Quick-Chess/QuickChess_Frontend/releases/download/android-debug-latest/quickchess-debug.apk)** (open the link on the phone). Building, debugging and the native project: [docs/dev/android.md](docs/dev/android.md).

## Deployment

QuickChess runs in production at:

| Part                 | Where                                         | URL                           |
| -------------------- | --------------------------------------------- | ----------------------------- |
| Frontend (this repo) | Static build (`dist/`) on AWS Amplify (HTTPS) | https://chess.quadtekk.in     |
| Backend              | Node.js on AWS EC2 behind nginx               | https://chess-api.quadtekk.in |

- **Deployments are done by the maintainers** from `main`, so contributors don't need server access. A merged pull request goes out with the next deployment.
- **AWS Amplify** builds the site from `main`. Its settings must have the environment variable `NEXT_PUBLIC_BACKEND_URL=https://chess-api.quadtekk.in` (written into the build, so change it and redeploy together) and a rewrite of every path without a file extension to `/index.html` (200), so links like `/game/<id>` open the app. The backend's `CORS_ORIGINS` must contain `https://chess.quadtekk.in`.

  The rewrite (Hosting → Rewrites and redirects → JSON) must leave real files alone, including `sw.js`, `manifest.webmanifest` and `offline.html` of the Home Screen app (#68):

  ```json
  [
    {
      "source": "</^[^.]+$|\\.(?!(css|gif|ico|jpg|jpeg|js|png|txt|svg|woff|woff2|ttf|map|json|webp|webmanifest|xml|wasm|html)$)([^.]+$)/>",
      "target": "/index.html",
      "status": "200",
      "condition": null
    }
  ]
  ```

  Optional: a custom header `Cache-Control: no-cache` for `/sw.js`, so a deploy is noticed at once (browsers check it at least every 24 hours anyway).

- **Hosting your own copy:**
  1. Build with `NEXT_PUBLIC_BACKEND_URL` set to your backend.
  2. Serve `dist/` from any static host.
  3. Make the host answer unknown paths with `index.html`, so links like `/game/ABCD1234` work.

## Continuous integration

Every pull request runs **one workflow, PR checks**. **Nothing runs until the pull request has the `READY_FOR_REVIEW` label**; then all ten checks run, and **all must pass** to merge into `main`:

| Check                        | What it verifies                                                                                                                                      |
| ---------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------- |
| Ready for review             | The pull request has the `READY_FOR_REVIEW` label. Without it, this fails within seconds and nothing else runs                                        |
| Linked issue                 | The description closes an issue, for example `Closes #12`                                                                                             |
| Issue assigned to PR author  | That issue is assigned to the pull request's author                                                                                                   |
| Issue status: In Code Review | That issue's Status is **In Code Review** on the [project board](https://github.com/orgs/Quick-Chess/projects/3)                                      |
| Type check (TypeScript)      | `npm run typecheck`                                                                                                                                   |
| Lint (oxlint)                | `npm run lint`                                                                                                                                        |
| Formatting (Prettier)        | `npm run format:check`                                                                                                                                |
| Unit tests (Vitest)          | `npm run test:coverage` (coverage in the job summary, reports as an artifact; [latest on `main`](https://quick-chess.github.io/QuickChess_Frontend/)) |
| Production build             | `npm run build`                                                                                                                                       |
| End-to-end                   | The [Playwright suite](https://github.com/Quick-Chess/QuickChess_E2E): two players in two browsers, a full game, Past games                           |

**Main build** also builds `main` after every merge.

**Merging** needs an approval from a member of the **code_reviewers** team, every check passing and every review conversation resolved. The author then merges with **Squash and merge**. Details, including the teams and roles, are in [CONTRIBUTING.md](CONTRIBUTING.md#roles-and-access).

## Contributing

Contributions are welcome: bug fixes, tests, docs, accessibility and features.

1. **Find an issue** in [Issues](https://github.com/Quick-Chess/QuickChess_Frontend/issues), or open one, and ask to be assigned.
2. **Branch and code.** Fork the repository, or branch if you're on the team, then make your change with tests.
3. **Run checks.** Run the CI commands above locally.
4. **Open a pull request** with `Closes #<issue>` in the description and fill in the template.

Read **[CONTRIBUTING.md](CONTRIBUTING.md)** for the full workflow, branch naming, commit style and how the checks work.

## Security

**Please don't report security vulnerabilities in public issues.** Report them privately through GitHub: **Security → Report a vulnerability** in this repository.

## License

[MIT](LICENSE) © QuickChess contributors
