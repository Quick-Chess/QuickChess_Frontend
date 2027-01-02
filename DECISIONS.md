# QuickChess frontend — decisions log

Every design decision that is not obvious from the code: what was chosen, what else was
considered, and why. Newest step at the bottom. The backend has its own log in
`../QuickChess_Backend/DECISIONS.md`.

Format per entry: **Decision** — why. _Alternatives:_ what was not chosen and why not.

---

## Process

- Same as the backend: options with pros and cons first; build; type-check, lint and a live run
  on localhost; the user's approval; then tests (Vitest + React Testing Library). No git yet.
- **Own decisions log** (this file) instead of a section in the backend's: the frontend is a
  separate project and will likely be a separate repository.

## Step F48 — The Android app signs in with cookies, served as chess.quadtekk.in (GitHub issue #136, epic #135)

Supersedes the token login of #72 (and DECISIONS F29's `https://localhost` page address).

- **Why it works:** cookies marked `SameSite=Lax` are sent only to the page's own site. The app's
  page ran on `https://localhost`, so every API call was cross-site and the app needed bearer
  tokens, a client header and WebSocket tickets. Capacitor's `server.hostname` makes the page
  `https://chess.quadtekk.in` while every file still comes from the APK (offline start, same
  speed). The API, `chess-api.quadtekk.in`, is then the same site (`quadtekk.in`) and its cookies
  are first-party, exactly as on the website. One login path for every device, and better-auth
  (backend #138) migrates it once.
- **What went:** `tokenAuth.ts`, the `ApiClient`'s token branch (`usesTokens`, `socketParams`,
  renewal on `401 MISSING_TOKEN`), the socket's ticket fetch and its 4401 retry. The app now runs
  the website's code path. The old refresh token is deleted from secure storage at the first start
  (`forgetOldRefreshToken`); the plugin goes after #137.
- **The version:** without the client header the server reads the app's version from the
  User-Agent, `QuickChessAndroid/<versionName>` (Capacitor `appendUserAgent`, set at sync time from
  the workflows' `VERSION_NAME`, the same value Gradle builds in; backend #145). It reaches
  WebSocket upgrades too, which a custom header can't.
- **Old apps stay safe:** `android/native-level` goes from 1 to 2. The web code from here on
  expects cookies, so live updates built from it skip APKs with level 1 (still on
  `https://localhost` and tokens) and those apps look for the APK update instead (#76). The
  backend keeps their token login until #137 raises `MIN_ANDROID_VERSION`.
- **Cookies on disk:** the WebView writes cookies to disk only now and then; `MainActivity`
  flushes them in `onPause`, so a login survives the app being killed in the background.
- **Rules from now on:**
  - the website and the API must stay on one site;
  - app code never fetches from `chess.quadtekk.in` (Capacitor answers it from the APK);
  - changing the hostname or scheme needs a new APK.

  A native iOS app (Capacitor iOS can't serve `https://chess.quadtekk.in`) would need tokens again.

- **Accepted costs:**
  - everyone logs in once after updating;
  - on-device settings kept in `localStorage` (mute, dismissed banners) start fresh, because the page's address changed.
- **Local builds:** page and API must be the same site there too. `ANDROID_LOCAL_BACKEND=1` serves the page on `http://localhost`, and `adb reverse tcp:3000 tcp:3000` puts the API on `http://localhost:3000` (docs/dev/android.md).

## Step F47 — Coverage and test reports (GitHub issue #118)

- **`@vitest/coverage-v8`** over all of `src` (untested files count as 0%), plus Vitest's HTML test
  report; `scripts/test-reports.mjs` writes a summary and a landing page from both.
- **Visible everywhere, gated nowhere** (the user's choice): every PR shows the totals and the
  least-covered files in its job summary and attaches the reports; `main` publishes them to GitHub
  Pages. A PR fails only when a test fails, never on a percentage.
- **The reports are generated even when tests fail** (`scripts/run-tests-with-reports.mjs`), so the
  report says what failed.
- **A slow first load is not a test's job:** the Insights tests load the on-demand page once in
  `beforeAll`; under coverage that load took over 5 s and timed out the first test.

## Step F46 — Dependency overrides for security alerts (GitHub issue #108)

- **`overrides` in package.json** for a vulnerable package that a dependency pins and that has no
  fixed release upstream: `@tailwindcss/typography` 0.5.20 pins `postcss-selector-parser`
  6.0.10 (Dependabot: quadratic parsing, fixed in 6.1.5), so its copy is overridden to ^6.1.5.
  Development-only (it builds the docs' CSS); the built CSS is byte-for-byte the same.
- **Remove an override** once the dependency itself requires the fixed version (`npm ls
postcss-selector-parser`); an override left behind can hide a later, real conflict.

## Step F45 — The Insights page (GitHub issue #101)

- **What and for whom:** `/insights`, every logged-in player, all of backend #106's numbers
  (the user's choice; admin-only parts can come later). Counts only: the page has no names to
  show because the API sends none.
- **Recharts** (MIT, the user's choice) for the charts over time, **loaded on demand**
  (`React.lazy`): its chunk downloads only when the page opens, so the game screens and the
  Android app's start stay as fast as before. Simple shapes (segmented bars, ranked bars, the
  heatmap) are plain HTML: lighter and easier to make accessible. _Alternative:_ our own SVG
  charts (no dependency, more code to maintain).
- **Colour by method, not taste:** the dataviz checks (lightness band, chroma, colour-blind and
  normal-vision separation on all pairs, 3:1 contrast) were run on the dark card surface. The
  brand amber-500 is too light for marks there, so series use amber-600, blue and aqua, in that
  fixed order, at most three per chart. Status colours are reserved and always come with an icon
  and a word. Text never takes a series colour.
- **Readable without hovering:** every chart has a one-line summary (also its accessible
  description) and a **Table** switch with the same numbers; tooltips only add to that.
- **Live without waste:** the summary refreshes every 15 s and the trends every 60 s (both
  cached by the server), paused while the tab is hidden; a new range keeps the old charts on
  screen, faded, until the new numbers arrive. Hours and days follow the viewer's clock
  (`utcOffset`).
- **Health thresholds** (`health.ts`): p95 under 300 ms, server errors under 1%, event-loop
  delay under 50 ms, database under 100 ms, memory under 512 MB are healthy; a judgment for one
  small server, one line each to change.
- **Home Screen app:** it now sends `X-QuickChess-Surface: home-screen` on every request
  (`ApiClient` `extraHeaders`), so the Apps section can tell it from the website.

## Step F44 — Live updates of the app's web code (GitHub issue #77)

- **`@capgo/capacitor-updater` 9 (MPL-2.0), self-hosted, manual mode:** no Capgo cloud, no stats
  (`statsUrl: ''`), `autoUpdate: false`. Our code decides when (`features/live-update`), and the
  bundle is a GitHub pre-release, `android-live`, read the same way as the APK releases (#76).
  _Alternatives:_ Capgo cloud (an account, a paid service, data to a third party); Ionic Appflow
  (paid, being retired); our own updater (unpacking, swapping the WebView's folder and rollback
  are what the plugin already does well); `server.url` pointing the app at the website (no
  offline start, and every change goes live unchecked).
- **Signed and encrypted bundles** (the user's choice): the CLI signs offline with a private key
  kept as a secret, and the app checks against the public key built into it. A bundle from
  anywhere else is refused, even if the release were changed by hand.
- **Applied on the next start only** (`setMultiDelay` with `kill`, then `next`): never during a
  game, not even when switching apps. A bundle that doesn't call `notifyAppReady` within 10 s is
  rolled back and never retried.
- **Newer = later commit time** (`NEXT_PUBLIC_BUILD_TIME`, the commit's Unix time, baked into
  the APK's code and each bundle): one clock for both apps. The prod and Dev apps count their
  versions differently, so `builtinMinimum` (which compares bundle and APK versions) is off.
- **Native level** (`android/native-level`, a number in `BuildConfig`, read through
  `AppUpdaterPlugin.nativeLevel`) instead of a minimum APK version: the two apps' version
  numbers can't share one minimum. A bundle needing a higher level is skipped and the APK update
  is offered. Old apps without the method count as 0.
- **Both apps follow `main`** (the user's choice), like the website. **Three Android releases:**
  one signed APK, one debug APK and one live bundle (the user's choice, instead of attaching the
  bundle to the debug release).

## Step F43 — The game screen made for phones (GitHub issue #67)

- **Board first:** less page padding on phones (`p-3`) and a header that wraps instead of
  growing (the name moves out below `sm`), so on a 360 × 640 phone the board fills the width with
  both clocks visible. The board sits in a reserved square (`aspect-square`): no layout shift
  while it loads.
- **Thumb reach:** during a game, Offer draw / Resign (and the draw answer) are one toolbar,
  fixed at the bottom on phones (above the gesture bar: `env(safe-area-inset-bottom)`), back in
  the side panel from `md` and on phones turned sideways. Resign still asks first.
- **Sideways phones:** a custom Tailwind variant, `short-landscape` (landscape and at most 520 px
  high), puts the side panel next to a board sized from the screen's height.
- **Touch, in CSS only** (index.css): no double-tap zoom anywhere (`touch-action: manipulation`,
  pinch still works); on the board no scrolling, zooming, selection or long-press menu
  (`.board-surface`); and while a board is shown (`html:has(.board-surface)`), no pull-to-refresh
  or bounce. Buttons are at least 44 px on touch screens (`pointer-coarse:min-h-11` in the kit);
  the promotion chooser's pieces grow from 64 to 80 px from `sm` and have names.
- **Clocks:** amber under 30 s, red and pulsing under 10 s (no pulse with reduced motion);
  `clockUrgency` in clock.ts. The last move and check were already highlighted, and the pieces are
  SVG, so they stay sharp.
- **Real phones:** layout and touch need checking on an Android phone and an iPhone in both
  orientations (screenshots in the PR), which the tests can't do.

## Step F42 — The Home Screen app (PWA) for iPhone and Android browsers (GitHub issue #68)

- **Manifest** (`start_url` `/lobby`, standalone, the brand colours and #69's icons) and the iOS
  meta tags through Next's `appleWebApp` (black-translucent status bar: the page already pads
  itself with `env(safe-area-inset-*)`).
- **A hand-written service worker** instead of a library (Workbox, next-pwa): the app is one
  static page, so the rules are short and easier to check. `scripts/make-service-worker.mjs` runs
  after `next build`, lists index.html with the scripts and styles it loads plus the icons and
  the offline page, and names the build by a hash of their content: an unchanged deploy is not
  an "update".
- **Cache rules:** only GET requests to the site itself. The API lives on its own address and is
  never handled (nor `/api` or `/ws`, used in development); pages get the cached index.html
  (app shell), else the network, else `offline.html`; hashed `/_next/static` files cache first;
  other files network first. Old builds' caches are deleted on activation.
- **Updates wait** for "Update available → Reload" (`SKIP_WAITING`), and the banner is hidden on
  game pages, so a deploy never interrupts a game. Open pages look for a new build every 30 minutes
  and when they come back to the front.
- **Install prompts:** the iPhone Safari banner, at most once a week, never once installed. On
  Android, Chrome's own install prompt is left as is, and the Android app is offered by #78.
- **The tests run the real worker** (the template evaluated with fake caches and network).
- **Amplify's rewrite** now leaves `.html` files alone (for `offline.html`); README.
- Lighthouse 12 removed its "PWA" category, so #66's "PWA 90+" is checked by installability in
  Chrome's DevTools (Application → Manifest) instead.

## Step F41 — The QuickChess mark and generated icons (GitHub issue #69)

- **A real mark** replaces the template's lightning-bolt favicon and Capacitor's default Android
  icons: a "Q" drawn as a clock face (quick games, the clocks) with a pawn inside, amber and light
  on the app's dark background, the UI kit's own colours. Geometry only, no fonts, so it renders the
  same in every tool, and stays readable at 48 px.
- **One master, one command:** `assets/brand/mark.svg` + `scripts/make-brand-assets.mjs`
  (`npm run brand`) with `sharp` (already installed through Next; now a direct dev dependency).
  `@capacitor/assets` was not used: it would need PNG masters made by hand and doesn't make the
  monochrome layer or our web icons the way the manifest needs them, so one small script covers
  all of it.
- **Android:** adaptive icon with a dark background colour, the mark scaled into the 66 dp safe zone,
  and a monochrome layer for Android 13 themed icons; Android 12+ launch screen from the same
  layer on the brand background (`windowSplashScreen*`), generated `splash.png` for older
  versions. The unused default vector drawables were removed.
- **Web:** favicon (SVG), 180 px `apple-touch-icon`, 192/512 icons in "any" and "maskable" form
  (used by the manifest, #68). The header shows the mark.
- **Screenshots** for the download page and a Play listing need the real app on phones; they are
  left to the manual checks of #67/#68.

## Step F0 — Project setup

- **Separate sibling folder `QuickChess/QuickChess_Frontend`.** Builds and deploys on its own;
  can become its own git repository. _Alternative:_ inside the backend folder as one repo — easier
  type sharing, but mixes tooling, docs and future git setup.
- **React + TypeScript + Vite.** Largest ecosystem, most chess board components, simple fast
  tooling. _Alternatives:_ Svelte (fewer chess components), Vue (no advantage here), Next.js
  (server rendering and its own server, not needed for a game page), plain JS (painful with
  several screens, state and reconnects).
- **Board: `react-chessboard`** (MIT): drag-and-drop and click-to-move, highlighting, flipping.
  _Alternatives:_ `chessground`, the lichess board — the best one, but **GPL-3.0**, which would
  require releasing the frontend under the GPL; our own board — lots of work (drag, touch,
  animation).
- **chess.js in the browser for move hints only** (dots on legal squares, knowing when to ask for
  a promotion piece). The server is still the only judge: the page shows a move only after the
  server's `game_state`. _Alternative:_ no hints, as on the test page — simpler, worse to play.
- **Dev proxy, one origin.** The page calls `/api/...` and `/ws`; Vite forwards them to
  `localhost:3000` and removes the `/api` prefix. No CORS setup in any environment.
  _Alternative:_ call `localhost:3000` directly + `CORS_ORIGINS` on the backend — CORS settings
  in every environment.
- **`/api` prefix on the frontend side only.** Keeps page routes (`/game/:id`) and backend routes
  (`/games/:id`) clearly apart; the proxy removes it, so the backend is unchanged. If the backend
  later serves the frontend itself, it would mount its router under `/api` (one line).
- **Production (not set up yet):** a reverse proxy or the hosting platform's rewrites on one
  domain: `/` → built files (unknown paths → `index.html`), `/api/*` → backend without `/api`,
  `/ws` → backend WebSocket. Alternative to decide later: the backend serves `dist/` itself (one
  process, but frontend and backend deploy together).
- **Types copied into `src/api/types.ts`**, kept in sync by hand. Dates are strings there (JSON).
  _Alternative:_ a shared package with npm workspaces — no copies, more setup than this size
  needs.
- **Two screens with React Router** (`/` lobby, `/game/:gameId` game) and **React's own state**
  plus one WebSocket hook (coming in F2). No Redux or similar: one game at a time doesn't need it.
- **Tailwind CSS** (v4, via its Vite plugin) for styling.
- **Kept from the Vite template:** oxlint (the template's linter; fast, enough for now) and
  TypeScript settings. Added Prettier with the backend's settings so both projects look the same.

## Step F1 — Log in, sign up, play as guest

- **The first screen is the login screen** (`/`), with a link to sign-up (`/signup`) and a
  "Play as guest" button. Logged-in users and guests skip it and go to the lobby.
- **Pages that need a player** (`/lobby`, `/game/:id`) send visitors without a session to the
  login screen and remember the page; after logging in or "Play as guest" they land on it. So a
  shared game link opened while logged in goes straight to the game as that account; opened
  while logged out it shows the login screen first. (Narrowed in F6: only game links are
  remembered; everything else lands in the lobby.)
- **Where tokens are kept:**
  - user login token → `localStorage`: stays logged in after closing the browser, shared by
    every tab (two tabs = the same user).
  - guest token → `sessionStorage`: one guest per tab, so two tabs can play each other (as on
    the test page); gone when the tab closes.
  - Logging in removes the tab's guest token. "Log out" / "Leave" removes both.
    _Alternative:_ an `httpOnly` cookie (page scripts can't read it, safer against XSS) — needs
    cookie and CSRF handling on the backend; see open items.
- **A saved token is checked with the server when the page opens** (`/auth/me` or
  `/guests/me`; one `GET /me` since F18). Rejected (401) → deleted; server unreachable → kept for the next try. A
  "Loading…" state covers the check, so the login screen doesn't flash for logged-in users.
- **Validation is the server's job.** The forms show the server's messages next to the fields
  (`VALIDATION_ERROR` details, `USERNAME_TAKEN`, `EMAIL_TAKEN`). The browser only checks that
  the two passwords match (the server never sees the second one).
- **One login field for username or email**, matching the backend's `{ login, password }`.
- **Session state lives in one React context** (`session/`): `useSession()` gives the current
  session and `login`, `signup`, `playAsGuest`, `logout`.
- **Checked by hand in Chrome:** sign-up (too-short password shows the server's message),
  lobby greeting, reload keeps the login, log out, wrong password message, log in by email,
  play as guest. Approved by the user; tests still to write.

## Step F2 — Lobby

- **Two cards: "New game" and "Join a game".** New game: White / Random / Black (default
  Random), then Create → `/game/<ID>`. Join: type the ID **or paste the whole link**; the ID is
  taken out of the link.
- **Join is checked in the lobby** (`POST /games/:id/join`) before going to the game page, so
  "no such game" / "game full" show where the ID was typed. The game page calls join again
  when it opens; that is harmless (join is idempotent) and makes shared links work the same
  way for both players.
- **An ID with the wrong shape is refused in the browser** (8 characters from the backend's
  alphabet), saving a request; whether the game exists is still the server's answer.
- **A rejected token (401) logs out**, and the login screen brings you back afterwards.
- **The game page is a first version** until F3: it shows the ID, a "Copy link" button, your
  color, both players (guest or user) and the status, with a "Check again" button while
  waiting. (Replaced in F3.)
- **Your recent games** (added after F3, the user's suggestion): a list under the two cards, one
  row per game (opponent, your color, result or "waiting"/"in progress"). A row opens the game:
  live if it's still going, the final position if it's over. Hidden when empty.
- **Logging out forgets the current page** (bug fix after F3). Before, logging out on a game
  page remembered that page, so the next login, or a new guest, was sent back to the old game
  (a new guest even got "game already has two players"). Now Log out / Leave goes to the login
  screen with nothing remembered, and the next login lands in the lobby. Coming back to a page
  after login is only for opening a link while logged out, or a token rejected mid-game.

## Step F3 — Board and live game

- **Two steps on the game page:** first `POST /games/:id/join` over HTTP (seats you; shows "no
  such game" / "game full"), then the WebSocket for everything live. The HTTP answer is shown
  at once, so the board appears without waiting for the socket.
- **One WebSocket connection per tab** (`game/useGameSocket.ts`): auth → `enter_game` → every
  `game_state` replaces the shown state. Reconnects after 1 s, 2 s, 4 s … 10 s; close code 4401
  logs out. Each tab has its own connection; the server groups them by game id into a room.
- **Board: react-chessboard v5**, drag or click-then-click. chess.js in the browser gives the
  dots on legal squares and knows when to ask for a promotion piece (own chooser: v5 has none).
  Board flipped for Black; last move highlighted.
- **A move is shown immediately, before the server confirms it** (changed from "only after the
  server's answer"). After a drag the board already shows the piece moved, so waiting would make
  it jump back and forth. The server's next `game_state` replaces it; if the server refuses the
  move, the position goes back and the reason is shown. The server still decides.
- **Clocks count down in the browser** from the server's last snapshot, redrawn every 100 ms;
  under 10 s they show tenths; the running clock turns red under 30 s. Same for the 60-second
  first-move countdown.
- **Resign asks "Yes, resign / No" on the page**, not with a browser `confirm()` dialog.
- **Errors from the server** (not your turn, game over, …) are shown until the next game state.
- **Check and game over are shown clearly** (added after the user's feedback that a checkmate
  only appeared as a line of text):
  - Check: the checked king's square glows red (found with chess.js from the shown position, so
    it also stays on after checkmate), and the status line turns red: "Check! …". The status line
    reads the check from the server's last move (`+` at the end of its SAN).
  - Game over: a panel over the board with the reason ("Checkmate", "Out of time", …), the
    headline (You won / You lost / Draw) and the full sentence; "View board" closes it to see the
    final position, "New game" goes to the lobby. It also shows when opening a finished game from
    "Your recent games".
  - _Alternative:_ a browser `alert()` — blocks the page and looks out of place.
  - The side panel no longer repeats the result and "New game" while the panel is open (the
    user's feedback); after "View board" it shows "Show result" and "New game".
- **Sounds, generated with the Web Audio API** (`game/sounds.ts`): move, capture, check, opponent
  joined, win, loss, draw. No sound files, no package. Played when a new state arrives from the
  server, not for the state the page opened with. Browsers only allow audio after a click or key
  press on the page, so audio starts on the first one. A "Sound on/off" button on the game page,
  saved in `localStorage` (all tabs). _Alternatives:_ recorded sound files — nicer, but need
  files with a suitable license; a sound library (howler.js) — not needed for a few short tones.
- **Confetti for the winner** (`components/Confetti.tsx`): a canvas over the page for ~4.5 s,
  ignores the mouse, skipped when the system asks for reduced motion. Only when the game ends
  while the page is open, not when opening an old finished game. _Alternative:_ the
  `canvas-confetti` package — less code of our own, one more dependency for a ~70-line effect.
- **Moves in plain English** (`game/moveText.ts`): "Knight g1 to f3", "Queen h5 takes pawn on f7,
  checkmate", "Castles kingside (short)", "…, becomes a queen", "(en passant)". The game is
  replayed with chess.js to know which piece moved and what it took; the chess notation (SAN) is
  still shown small on the right. One line per move, the list scrolls to the newest.
- **Undo (takeback)**, rules on the backend (Step 11): after your move, an "↶ Undo move (4 s) · 3
  left" button counts down for 5 s; the opponent then sees "wants to undo their last move:
  Accept / Decline" with a short sound. While waiting, the asker sees "Waiting for your
  opponent…".
- **Rematch**: a green "⟳ Rematch" button in the result panel (and in the side panel after "View
  board"). The opponent sees Accept / Decline; on accept the server creates the new game and
  **both screens move to it by themselves** (the finished game's state carries its id). An old
  game opened later shows "Go to the rematch" instead of jumping.
- **WebSocket logs in the browser console** — **temporary, for debugging and testing in
  development only; to be removed later** (see Open items) (`game/wsLog.ts`, the user asked): `[ws] → move`
  (sent, amber), `[ws] ← game_state` (received, green, the full message to expand), open /
  closed with code / reconnecting. On in `npm run dev`; in a production build only after
  `localStorage.setItem('quickchess.wsLog', '1')`. The token in `auth` is printed as
  `[hidden]`.
- **Undo moved under the board** (the user's request), next to your own clock, where you look
  right after moving; the opponent's Accept / Decline appears there too.
- **Absent players** (backend Step 13; replaces a first "no move for 3 minutes" warning the
  same day):
  - While it's your turn, any click, key, scroll or mouse movement on the page sends
    `still_here` (at most every 30 s), so a player who is at the page is never asked anything.
  - After 2 minutes without any: under the board, "⚠ Are you still there? Answer within 42 s or
    you lose. [I'm here]" with a sound. The opponent sees "Checking if Black is still there…".
  - Opponent disconnected: "Black disconnected. They lose in 42 s unless they reconnect." (with
    a sound). Your own connection lost: "Connection lost. Reconnecting… If you're not back within
    1 minute, you lose."
  - The opening-move text says "or you lose"; it only exists for White's opening move.
- **Each game id gets a fresh page** (the route component is keyed by the id), so moving to the
  rematch starts clean: new connection, clocks, sounds, result panel.

- **Types synced with the database step** (backend Step 15): each move has `clockMsLeft` (the
  mover's clock right after it) and a game has `rematchOf`. Not shown on screen yet (move times
  could be shown in the move list later).

- **Your record in the lobby** (backend Step 16), for logged-in users only: four boxes —
  Games, Won, Lost, Drawn — over the saved games ("no finished games yet" at zero). Hidden for
  guests (they have no saved games) and if the request fails.
- ~~Saved games that can't be opened~~: replaced in Step F5 (Past games page and replay).

## Step F4 — Tests (after approval)

Written once the user confirmed everything works on localhost. 86 tests; `npm test`
(`npm run test:watch` while working).

- **Vitest + React Testing Library + jsdom** (a simulated browser in Node). Vitest uses the
  same Vite config, so no second build setup. _Alternative:_ Jest — needs its own TypeScript/ESM
  setup (as on the backend); Playwright — a real browser, slower; worth adding later for a few
  end-to-end checks against the real backend.
- **No backend in tests**: `fetch` and `WebSocket` are replaced with fakes
  (`src/test/helpers.tsx`); the test plays the server's part (sends `game_state`, errors,
  closes the connection) and checks what the page shows and sends. Never touches a running
  server. _Alternative:_ mock our own modules (`useGameSocket`, `api`) — simpler, but then the
  hook and the API wrapper wouldn't be tested.
- **Tests render the whole app at an address** (`renderApp('/game/AbCd2345')`) with the real
  session and routes, so redirects (login → back to the game link) are tested as users see them.
- **Test files sit next to the code** (`LoginPage.test.tsx` beside `LoginPage.tsx`), the usual
  Vitest layout; type-checked with the app, not included in the build.
- The temporary WebSocket logs are silenced in tests (mocked in `src/test/setup.ts`).
- Covered: result / status texts, moves in English, clock helpers, the API wrapper, game-ID
  parsing; F1 login / sign-up / guest / saved token / redirects; F2 create, join, recent games;
  F3+ the game page (connect, moves, check, errors, resign, draw, game over, rematch, undo,
  activity check, disconnects, rejected token).
- **Two bugs found by the tests, fixed:**
  - Countdowns could show 1 s too much for up to 0.1 s after a new state (the page's "now" is
    refreshed every 100 ms and could be older than the arrival time). Elapsed time is now never
    negative.
  - Activity (`still_here`) was not reported during the first 30 s after opening or reloading
    the page: the "at most every 30 s" limit counted from page load instead of from "never
    sent". A player reloading late in their turn could have lost despite being active.
- **A flaky test helper, fixed later:** the game-page tests looked for the WebSocket as soon as
  the page heading appeared, but React may open it (in an effect) a moment later; under load
  some tests failed with "No WebSocket was opened". The helper now waits for the socket itself
  (6 full runs clean).

## Step F5 — Past games page and replay (backend Step 17)

The user decided: finished games leave the lobby and get their own page with filters and
pages; the server keeps a finished game only for the rematch window.

- **Lobby: "Your current games"** (waiting / in progress only) replaces "Your recent games".
  Accounts also see the record boxes and a **Past games →** link (also in the header).
- **Past games (`/past-games`)**: filter All / Won / Lost / Drawn (result only for now; time
  controls later), 20 per page, newest first, page navigation at the end of the list
  (← Previous · 1 … 4 5 6 … 12 · Next →) with "Showing 21–40 of 57".
  - The filter and page are in the address (`?result=win&page=2`), so Back, reload and
    bookmarks keep them. _Alternative:_ component state only — simpler, but Back after opening
    a replay would return to page 1 / All.
  - A new filter starts at page 1. "All" and page 1 are left out of the address.
  - Guests see "Past games are kept for accounts only".
- **Replay (`/past-games/:id`)**: read-only board (same board component, moving turned off),
  both players with their clocks, the result, and the move list.
  - Step through with ⏮ ◀ ▶ ⏭, the arrow keys (← → Home End), or by clicking a move. Opens on
    the final position.
  - The positions are computed in the browser from the saved moves with chess.js (the server
    stores moves, not positions). Clocks at each step = each side's time after its last move
    so far; the final position shows the clocks when the game ended.
  - A game against a guest has no saved moves: final position only, with a note.
- **Rematch window**: when the server says `rematch.closed`, the Rematch button becomes
  "Rematch is no longer available". Opening a game link that is no longer live: for an
  account, if the game is in its past games, the page goes to the replay instead of an error.
  The "not found" message now explains the 2-minute window.

## Step F6 — Where login and sign-up land; game invites

- **Log in, sign up, "Play as guest" → the lobby**, with one exception: a shared game link
  (`/game/:id`) opened while logged out. Then the visitor lands in that game afterwards.
  - Before, any protected page was remembered (e.g. a Past games replay), so a login could
    land on an old replay instead of the lobby. `useReturnTo()` now honours only `/game/:id`.
  - _Alternative:_ remember every page (the usual "return to where you were"). Rejected: the
    user wants a fresh login to start in the lobby; only an invite should skip it.
- **Invite note**: when the remembered page is a game link, the login screen says "You've been
  invited to game X" with the three choices (log in, sign up, play as guest). The sign-up form
  shows the same note and a "Play as guest instead" button, so a first-time visitor can
  change their mind without going back.
- **Replay note fix**: a game with 0 moves (e.g. a draw agreed before the first move) said
  "Moves are saved only for games between two accounts", which was wrong for two accounts.
  It now says "No moves were played in this game."; the accounts note shows only when moves
  were played but not saved.
- **"Offer draw" is disabled until the first move** (tooltip says why), matching the
  backend's new `DRAW_TOO_EARLY` rule (backend Step 18). If the server refuses anyway, its
  message is shown as-is.
- **No Resign button while answering the opponent's draw offer**: only "Your opponent offers
  a draw" with Accept / Decline. Once it's answered (or a move ends it, see backend Step 18)
  "Offer draw" and "Resign" come back. While waiting on your OWN offer, Resign stays.
  - _Why:_ one decision at a time; resigning by mistake while meaning to decline a draw is
    the worst possible misclick.
- **The win/loss record moved from the lobby to the top of Past games** (user's choice). The
  lobby is only for creating/joining games and your current games; stats sit next to the
  games they count. With 0 games it shows nothing (the list already says "No finished games
  yet."). _Alternatives:_ remove it entirely, or keep it in the lobby.
- **Removed the "Past games →" link next to the record in the lobby**: the header already
  has "Past games" on every page, so it was a duplicate. The record stays in the lobby.

## Step F29 — Routing under a static export: React Router keeps choosing the screen (GitHub issue #65)

- **Problem:** a static export only has the pages that exist at build time, but game ids are
  made at run time (`/game/<id>`, `/past-games/<id>`). The same build must work in three places:
  the website (nginx, later Amplify), the Android app (Capacitor, files bundled in the app) and
  the iPhone Home Screen app (the website plus a service worker, #68). Shared links stay
  `https://chess…/game/<id>`.
- **How it was tested:** prototypes on the branch `spike/65-routing-options` (see its
  `spike/README.md`), built with `next build` and served by two small stand-in servers. One copies
  nginx's `try_files $uri $uri.html $uri/index.html /index.html` plus each option's rewrites. The
  other copies Capacitor 8/9's `WebViewLocalServer` from its source: **any address whose last
  part has no "." gets the root `index.html`**, never `game.html`; addresses with a "." are
  files (404 if missing). Checked: a shared link, a fresh load, a reload, a rematch to the next
  game (client-side navigation), Back and Forward. Not yet on a real device: the Android check
  is part of #71, the iPhone check part of #68.
- **Option 1, App Router page with `/game?id=<id>`** (nginx redirects old `/game/<id>` links):
  - nginx: everything works, no full reloads.
  - Capacitor: a direct load (a reload, an app link, or any full load Next.js falls back to)
    showed the **root page** at `/game?id=…`, because Capacitor serves the root `index.html`
    and Next.js doesn't correct it. A start-up hand-off in the root page (`router.replace` to
    the real address) fixed it, but **every** App Router page needs it, not just games.
  - Links change to `?id=`.
- **Option 2, one exported placeholder page** (`/game/_`, the host serves it for every id):
  - nginx: works only if the host also maps the page data request (`/game/<id>.txt`) to the
    placeholder's; otherwise Next.js gets HTML, falls back to a full load, and it still works
    but slowly. `useParams()` returns `_`, so the id must come from the address.
  - Capacitor: **ruled out.** `/game/<id>.txt` doesn't exist in the app, so client-side
    navigation fails, Next.js falls back to a full load, Capacitor serves the root page, and
    with the hand-off the page **reloads forever**.
- **Option 3, chosen: keep React Router inside one exported page** (the setup from #46).
  - Every address gets `index.html`, which is the whole app; React Router picks the screen
    from the address. That is exactly what nginx, Capacitor and a service worker fall back to,
    so it works in all three places with **no per-route host rules**, and links stay
    `/game/<id>`.
  - Next.js still builds the app (Turbopack, TypeScript, CSS, the HTML page and its metadata,
    the static export).
  - _Given up:_ App Router file routes, per-route layouts and `loading.tsx`. Screens are still
    split per route with `lazy()`. The docs pages lose the option of prebuilt HTML for search
    engines; revisit if SEO for `/docs` matters.
- **Rules that follow:**
  - Navigate only with React Router (`Link`, `useNavigate`); never `next/link` or
    `next/navigation`'s router for screens. Next.js's router is never used, so it never fetches
    page data files or falls back to full loads.
  - The leave-game guard keeps React Router's `useBlocker` (no custom navigation guard needed).
  - `react-router` stays a dependency (#53).
- **Host configuration:**
  - nginx: `try_files $uri $uri/ /index.html;` (as today).
  - Amplify (#54): one rewrite, every path without a file extension → `/index.html` (200).
  - Capacitor (#71): nothing; its default (html5mode) already serves `index.html`.
  - iPhone app (#68): the service worker's navigation fallback is `/index.html`.
- **Sub-issues updated:** #45 (decision 1), #49, #50, #51, #52 and #53 now keep the routes in
  React Router and move the screens into feature folders.

## Step F28 — Next.js foundation: the current app inside a static export (GitHub issue #46)

- **Problem:** the restructure (#45) and the apps epic (#64) need Next.js: one build that serves the website and goes into the Android app (Capacitor). This
  first step changes the build only; every screen and behaviour stays as it was.
- **Static export (`output: 'export'`, `distDir: 'dist'`), no Next.js server.** Capacitor needs
  plain files, the current nginx setup keeps serving `dist/` unchanged, and server rendering
  couldn't read the session cookies anyway (they belong to the API's domain). _Alternative:_ a
  Next.js server on Amplify Compute — server rendering we can't use, and nothing to bundle into
  the app.
- **The whole app is one client-side page.** `src/app/[[...slug]]/page.tsx` renders the
  existing app (React Router inside, loaded with `ssr: false`) for every address; only `/` is
  generated and the static host answers every path with `index.html`, as before. It stays
  that way: see Step F29 (#65).
- **`src/pages/` → `src/screens/`.** Next.js treats a `pages/` folder as its older Pages Router
  and tried to build every file in it as a route.
- **`NEXT_PUBLIC_BACKEND_URL`**, checked with zod (`src/shared/config/env.ts`) and in
  `next.config.ts`, so a wrong value fails the build instead of the site. `VITE_BACKEND_URL` is
  still accepted for one release so existing build machines keep working.
- **Development:** `next dev` on port 5173 forwards `/api/*` to `localhost:3000` (dev-only
  `rewrites`). Next.js can't forward WebSockets, so in development the socket connects straight
  to `ws://localhost:3000`; the session cookie still goes along (cookies ignore the port) and the
  backend's dev `CORS_ORIGINS` already allows the page. _Alternative:_ a custom dev server with a
  WebSocket proxy — more code to keep for development only.
- **Docs pages:** the Markdown files are imported one by one as text (Turbopack `raw-loader`
  rule; a small transform in `vitest.config.ts`) instead of Vite's `import.meta.glob`. Adding a
  page now means one import in `src/docs/registry.ts`.
- **Tests stay on Vitest** (`vitest.config.ts`, still on Vite). Next.js isn't needed to render
  components in jsdom, and Next's Jest setup would mean rewriting every test.
- **Next.js pinned to exactly 16.5.2.** Windows Smart App Control blocked 16.5.3's native SWC
  binary on a maintainer's machine ("An Application Control policy has blocked this file").
  Older builds load fine. Upgrade once a newer version loads; never turn the protection off.
- **TypeScript 7 stays.** `next build` runs the type check (a type error fails the build), and
  `npm run typecheck` runs `next typegen` first so route types exist. `strict` is now written in
  `tsconfig.json` (one config instead of three) with the `@/*` → `src/*` alias.
- **`next dev` may not edit AGENTS.md** (`agentRules: false`, `experimental.agentUpgrade:
false`). Next.js 16.5 otherwise adds its own sections to AGENTS.md on every start; ours is
  written by hand.

## Step F40 — The download page and "Get the Android app" (GitHub issue #78)

- **`/download`** is public and part of the app (a route, not a separate site), so the Amplify
  rewrite serves it like every other page. It reads the newest release from GitHub's API for the
  version and size; if GitHub can't be reached, the stable `releases/latest/download` link still
  works, so the page never depends on it.
- **The QR code is a committed SVG** (`public/download-qr.svg`) encoding the page's production
  address, generated once with the `qrcode` package: the address never changes, so a QR library in
  the bundle would only add weight. Regenerate it if the domain changes.
- **"Get the app"** (header link and a one-time lobby banner) only in browsers on Android phones,
  never inside the app or on iPhone; closing or following the banner hides it for good on that
  device (`quickchess.getTheAppDismissed`). The site has no account menu, so the entry is a header
  link.
- Release reading moved from `features/app-update` to `shared/lib/appRelease.ts`, shared by both.
- Screenshots of the install steps wait for #69's screenshots.

## Step F39 — In-app updates of the Android app, and only one release per kind (GitHub issue #76)

- **Where updates come from:** GitHub's releases API, read from the app (no login, CORS allowed,
  60 requests an hour per address, hence at most one automatic check every 6 hours). The signed
  app follows `releases/latest`; "QuickChess Dev" follows the one debug pre-release. The version
  comes from the release title, the SHA-256 from the asset's `digest` (GitHub computes it on
  upload), so no extra file has to be fetched (release downloads don't allow requests from the
  app's origin).
- **Native plugin** `AppUpdaterPlugin` (after AthletiQ's), plus: the SHA-256 is computed while
  downloading and a mismatch deletes the file; a finished download is reused only after checking it
  again; free space is checked first; only `https` and only files in the app's `updates/` cache
  folder can be installed. Android's installer still asks the player and only accepts an APK
  signed with the same key.
- **Quiet by default:** automatic checks download in the background and only show "Update ready ·
  Install now"; failures wait for the next check. Checking by hand (tap the version) shows every
  step and error. No toast library: one banner component.
- **Update required:** the API client (426) and the game socket (4426, the reason is the minimum)
  report to a small store in `shared/lib`, so shared code doesn't depend on the feature; the
  feature shows a screen that can't be dismissed, starts the download itself and offers the
  browser download as a fallback.
- **Debug builds are numbered like signed ones** (`<major>.<minor>.<run>-debug` instead of
  `0.1.<run>`): the backend ignores the suffix, so `MIN_ANDROID_VERSION` would otherwise have
  marked every debug build as too old.
- **One signed release and one debug pre-release** (asked for by the owner): the release workflow
  deletes older `android-v*` releases after publishing; pull request APKs are run artifacts only.

## Step F38 — Fix: the Android app hung on the loading screen (GitHub issue #93)

- **Bug:** `secureStorage.ts` returned the Capacitor plugin object from an `async` helper.
  Capacitor's plugin proxy answers every property as a native method, so resolving the helper
  called a native `then`, which doesn't exist and never answers. The app reads secure storage
  at start (after `401 MISSING_TOKEN`, #72), so the session stayed "loading" forever; the docs,
  which need no session, worked. The unit tests mocked the plugin with a plain object.
- **Fix:** `withPlugin(action)` calls the method right after the import and returns only the
  method's promise. The test mock now behaves like the real proxy (answers `then`; unknown
  methods never answer): it hangs on the old code.
- **No more waiting forever:** `withTimeout` (`shared/lib/timeout.ts`) on native calls (secure
  storage 5 s, `App.getInfo` 3 s, falling back to no version) and a 20 s limit on every HTTP
  request (`AbortController` → `NETWORK_ERROR`, so the page offers to retry).
- **Rule** in AGENTS.md: never return or `await` a plugin object.

## Step F37 — The signed release pipeline (GitHub issue #75)

- **A separate workflow** (`android-release.yml`), not a job in the debug workflow: different
  triggers (by hand, and native changes on `main`), `contents: write` only where the release is
  created, and no cancelling half-way.
- **Versions without typing:** `versionCode` = run number; `versionName` = `major.minor` from
  `package.json` (now `1.0.0`) + run number. Unique and ordered, so the tag
  `android-v<versionName>` never collides and the backend's `MIN_ANDROID_VERSION` (`x.y.z`)
  compares correctly. AthletiQ's `1.0.<run>` with the base made editable.
- **Missing secrets:** by hand → fail naming them; push to `main` → skip with a warning (the
  secrets don't exist yet; a red `main` for that would teach people to ignore red).
- **Checksum published** (notes + `.sha256`) for #76's download check; the signature is checked
  with `apksigner` before publishing.
- **R8 checked on every app pull request** by an unsigned `assembleRelease` in the debug workflow:
  without it, a missing keep rule would only show in a signed release on a phone.
- **Version visible** in the app's header (native only) until the account menu (#66) exists.

## Step F36 — Leaving a game on a phone (GitHub issue #74)

- **The rule doesn't change** (60 s away loses); phones make it visible and recover fast.
- **One leave guard:** `LeaveWaitingGameGuard` became `LeaveGameGuard` with two questions:
  waiting (cancel and leave) and active ("Leave the game? If you're not back within 1 minute,
  you lose.", Stay focused). _Why one component:_ React Router supports one blocker at a time.
  If the game changes while a question is open (the opponent joins, the game ends) it closes
  and the player stays. The phone's Back reaches it through the router (F33's back handler).
- **Background/foreground** comes from `onAppActiveChange` (Capacitor `appStateChange` in the
  app, `visibilitychange` on the web and Home Screen app), replacing the socket's own
  `visibilitychange` listener: the WebView doesn't always report hidden on Android when the app is
  paused. Same behaviour: close on background during an active game, reconnect at once on return.
- **Your own countdown:** the server sends nothing while you're disconnected, so the socket
  records `lostAt` in its close handler (not during render) and the banner counts down from
  60 s. It's an estimate (the server's timer starts when it notices), clamped to 0–60.
- **The result says why:** "You were away for over 1 minute." instead of "You left the game."
  (it may have been a phone call); the opponent still reads "White left the game."

## Step F35 — Vibration and sound through one adapter (GitHub issue #73)

- **`shared/lib/feedback.ts`** is the only thing game code calls: `feedback.move()`,
  `capture()`, `check()`, `start()`, `end(result)`, `refused()`, `attention()`. Each plays its
  sound and vibrates. Platform code sits behind it: `shared/native/haptics.ts` (Capacitor
  Haptics in the app; `navigator.vibrate` in Android browsers; nothing on iPhone web, which has
  no vibration API).
- **Haptic kinds, not millisecond patterns, in the app:** the phone's own impact and notification
  haptics feel native and follow the system's touch-vibration setting. The web fallback uses
  short patterns (15 ms tap … 80/40/80 error).
- **`sounds.ts` moved to `shared/lib`** (feedback imports it; shared code can't import from
  `game/`). Mute keeps its old key and meaning (`quickchess.muted` = "1"), so players keep their
  choice; both settings use one `deviceSetting` helper.
- **Vibration toggle** next to Sound in the game header, only where `canVibrate()`; on by default.
- **Silent mode:** Web Audio plays on Android's media stream: the system's media volume decides.
  No extra plugin to read the ringer mode (not worth a native dependency).
- **Refused moves buzz** (no sound): the board already snaps back, the buzz says why you felt it.

## Step F34 — Token login in the Android app (GitHub issue #72)

- **Problem:** the bundled app's page is `https://localhost`; the API's `SameSite=Lax` cookies are
  never sent there (and third-party cookies are blocked anyway). Backend #99 added token login.
- **One switch:** `shared/api/instance.ts` gives the ApiClient a `TokenAuth` only when
  `isNativeApp()`. Session code, queries and screens are unchanged: they still call
  `authApi.me/login/signup/logout`. The website path is byte-for-byte the old one (its tests are
  untouched, and the socket opens synchronously as before).
- **Storage:** the access token only in memory (15 minutes, gone when the app is killed); the
  refresh token in `capacitor-secure-storage-plugin` (Android Keystore AES key; maintained,
  Capacitor 9 peer). _Why not Preferences/localStorage:_ readable from a rooted phone's or an
  adb backup's files. Backups are already off (F33), this is the second layer.
- **Restore at start:** no access token after a restart, so `GET /me` gets `401 MISSING_TOKEN`;
  with a stored refresh token the client renews once and repeats. No special start-up code.
- **Renewal** keeps the web rules: one at a time (shared promise), retry once. No cross-tab lock
  (one WebView). A refused refresh token clears both tokens. Logout clears them **before**
  calling the backend, so an offline logout still logs out on the phone.
- **WebSocket:** a ticket before every connect and reconnect (`socketParams` →
  `POST /ws-tickets`), with `client=android/<version>` for backend #100. A 4401 retries once
  with a new ticket (it may have expired on a slow network), then logs out. A ticket request
  that fails for the network retries with the usual back-off; a 401 logs out.
- **The tokens never leave the ApiClient:** zod schemas drop `tokens` from the answers the rest
  of the app sees; nothing is logged; the only token-like thing in a URL is the 30 s ticket.

## Step F33 — The Android app's foundation (GitHub issue #71)

- **Capacitor 9** (the issue said 8; 9.2 was current when the work started): `capacitor.config.ts`
  and the committed `android/` project. The web build is **bundled** (`webDir: 'dist'`, no
  `server.url`), as decided in #70. _Alternative:_ AthletiQ's shell that loads the live site —
  no offline start, and every page load needs the network.
- **App id `in.quadtekk.chess`** (#70). Debug builds are `in.quadtekk.chess.debug` ("QuickChess
  Dev"), so a test build never collides with the signed release app.
- **Security:** release builds are HTTPS-only and trust system certificates only; debug builds
  may use HTTP and user certificates (local backend, proxies). No Android backups: the login
  (#72) is tied to the device. WebView debugging only in debug builds (Capacitor's default).
- **One place for platform checks** (`shared/lib/platform.ts`) and **one for Capacitor calls**
  (`shared/native/`, every function a no-op on the website, plugins loaded on demand), so the
  website never pays for the app.
- **Back button:** closes a dialog (as Escape), exits from the start screens after a second
  press within 2 s, otherwise goes back through React Router, so the game's leave guard still
  asks. The game-over panel now closes on Escape too.
- **Offline screen = the existing "Cannot reach the server"**, which now retries by itself (on
  `online`, and after 5/10/20/30 s). It helps the website as much as the app.
- **Edge-to-edge:** `viewport-fit=cover` and safe-area padding on `#root`; also needed by the
  Home Screen app (#68).
- **CI:** `android.yml` builds a debug APK (JDK 21, `npm run android:sync`, Gradle) and publishes
  it as a rolling pre-release, one stable link per channel (`android-debug-latest` for `main`,
  `android-debug-preview` for pull requests). Signed releases come with #75.

## Step F32 — In-app docs as a feature module (GitHub issue #52)

- **`src/docs` → `src/features/docs`** (`model/` registry, `lib/` rehype plugins and the title
  hook, `ui/` pages, renderer, Mermaid). Moved with `git mv`; the code is unchanged apart from
  imports. The routes stay in React Router (Step F29).
- **One entry point, `index.ts` → `DocsPage`,** which loads the rest with `lazy()`. A test
  fails if any other file imports deeper into the feature, because a static import would put
  the docs back into the main bundle. Checked in the built site: the docs chunk downloads on
  the first `/docs` visit, Mermaid only on a page with a diagram.
- **Tab title on pages opened directly:** since Next.js (Step F28) renders the layout's
  `<title>` after the page had set its own, a directly opened doc showed "QuickChess". The
  hook now sets the title again when the `<title>` element changes (a MutationObserver).
  _Alternative:_ no title in the layout metadata — but the exported HTML needs one.
- **A diagram in "How a game works" never drew** (it showed its source): a `;` in a message
  ends a Mermaid statement. Reworded, and a test rejects `;` in diagrams.

## Step F31 — UI kit and design tokens (GitHub issue #48)

- **Problem:** every screen styled its own buttons, alerts, inputs and dialogs with long class
  strings (four copies of the small button, three of the error box), so the look drifted and the
  redesign (#45) would have to touch every copy.
- **`src/shared/ui`:** Button, Dialog/AlertDialog, Alert, Card, Field/Input, Badge, Spinner,
  PageHeader. Screens use these; links that look like buttons use `buttonClassName`.
  _Alternative:_ a component library (Radix, shadcn/ui) — more than this app needs today, and
  its look would still need these tokens; can be adopted behind the same components later.
- **Design tokens in `src/index.css` (`@theme inline`):** surfaces, lines, ink, accent,
  danger, success, two radii, card/dialog spacing, mapped to the current stone/amber values, so
  the page looks the same and a colour changes in one place.
- **`cx` uses tailwind-merge** (taught the token names): a screen's `className` replaces the
  kit's value of the same kind (`px-2` over `px-3`) instead of both landing in the page,
  where CSS order would decide.
- **Dialogs are our own small component** (fixed overlay, focus trap, Escape, focus restored,
  `aria-modal`), not `<dialog>`: tests run in jsdom, which doesn't implement `showModal`.
- **Resign is now an AlertDialog** (was an inline "Resign this game? Yes / No"); focus starts on
  "No". The leave-a-waiting-game question uses the same AlertDialog.
- **Alerts announce by tone:** errors and disconnects are `role="alert"`, the rest
  `status`; the game's status line is not announced (it changes every move).
- **Not converted:** the in-app docs (moved in #52) and the board's promotion chooser.

## Step F30 — Shared layer: zod models, the ApiClient class, TanStack Query, one error mapping (GitHub issue #47)

- **Problem:** the API types were a hand copy of the backend's (`src/api/types.ts`) and answers
  were cast to them unchecked, so a backend change could break a screen in odd ways. Error
  texts were spread over `games.ts`, `gameText.ts` and several screens.
- **zod schemas are the one source** (`src/entities/game/model`, `src/entities/player/model`):
  every HTTP answer and every socket message is checked, and the TypeScript types come from
  `z.infer`. _Alternative:_ classes for domain data — React state wants plain immutable
  objects, and a schema validates as well as types.
- **Dates stay ISO strings** (`z.iso.datetime`), checked but not turned into `Date`: the screens
  only format them, and strings survive caching and comparison. Decided once for every schema.
- **Unknown extra fields are dropped, missing or wrong ones refused.** A newer backend may add
  fields without breaking the app; a missing field is a bug (frontend and backend out of step).
  Enums (status, end reason) are strict: a new value must reach the frontend in the same
  release, as the AGENTS.md rule already asks.
- **A wrong answer is reported, not shown:** the `ApiClient` logs the zod issues
  (`console.error`, `reportInvalidResponse` option for a future error service) and throws
  `ApiError INVALID_RESPONSE`, which the player sees as "Something went wrong". A malformed
  socket message is logged and ignored, as non-JSON frames already were.
- **`ApiClient` is a class without React** (`src/shared/api/ApiClient.ts`): fetch, cookies,
  renewal (one at a time per tab, `navigator.locks` across tabs), field errors and the schema
  check, tested with a fake `fetch`. The app's instance is in `instance.ts`: `apiClient.ts`
  would be the same file as `ApiClient.ts` on Windows and macOS.
- **API modules:** `gamesApi` sits in `entities/game` because three features use it (lobby,
  live game, game history); `authApi` in `features/auth`.
- **TanStack Query is set up, not yet used by screens:** the provider (`app/providers.tsx`),
  retries only for unreachable/5xx (never for 4xx, wrong answers or mutations), 30 s
  `staleTime`, query keys per module. A 401 from any query or mutation reports a rejected
  session (`shared/api/sessionEvents.ts`) and the session goes to "nobody". The screens move to
  queries in #49 and #50. Devtools load only in `npm run dev`.
- **One error mapping:** `toUserMessage(error, { context })` in `shared/lib/errors.ts`. The
  context exists because `GAME_NOT_FOUND` means "no game with this id" when joining but "the
  rematch time is over" for an action in a live game.
- **Tests caught two fixture bugs:** empty-string dates and an `authenticated` message without
  its `player` — both impossible from the real backend.

## Step F27 — One WebSocket per game: `/ws/games/<id>`, final close codes (GitHub issue #44, backend #86; also #37)

- **Problem:** the backend now opens one connection per game seat at `/ws/games/<gameId>`,
  removed `enter_game` and the `gameId` in actions, and closes with new codes: `4000` (the game
  left memory), `4404` (no such game), `4403` (not your game). The hook reconnected on every
  code except 4401, so these (and `4429`, issue #37) would have looped on "Reconnecting…".
- **URL:** `socketUrl(gameId)` → `…/ws/games/<encoded id>`. The dev proxy's `/ws` key is a
  prefix, so it forwards the new path unchanged.
- **Nothing sent to start:** the server sends `authenticated`, `game_state` and
  `opponent_presence` on its own. Actions carry no game id (`ClientMessage` changed).
- **Final close codes (no retry, and no reconnect when the page becomes visible again):** the
  hook's `status` becomes `ended` (4000), `not-found` (4404), `forbidden` (4403) or `limited`
  (4429). 4401, 4409, 1001, the network backoff and the hidden-page rule are unchanged.
- **What the page shows:**
  - 4000 after a rematch: it already navigates to the new game (`rematch.nextGameId` arrives in
    the last state); the old connection just stops.
  - 4000 after the rematch window: the result stays; the Rematch button is replaced by **"View
    in past games"** (user's choice; every finished game is saved when it ends).
  - 4000 on a waiting game (e.g. the backend's 4-hour cleanup): "This game was closed." + lobby
    link. The side panel then says "This game was closed before anyone joined." (not "Send them
    the link"), "Copy link" is hidden, and leaving no longer asks "Leave and cancel this game?":
    there is nothing left to cancel (found in the local end-to-end check).
  - 4404 (e.g. the server restarted and live games were lost): the same path as a 404 from the
    HTTP join (user's choice): the replay if it's a saved game, else "No live game with this
    ID." One function (`showNotLive` in `GamePage.tsx`) serves both.
  - 4403: "You're not a player in this game." + lobby link (rare: the HTTP join checks first).
  - 4429: "Too many actions or open tabs. Wait a moment and reload the page." (issue #37, user's
    choice to include it). During a game it adds "If no other tab has this game open, you lose
    unless you're back within 1 minute.": the server's away rule runs once none of the player's
    tabs is connected, which this tab can't know.
- **After a final close nothing can be sent** (PR review): the board is locked, Resign and the
  draw and rematch buttons are hidden ("View in past games" stays), and an action that still
  gets through (`send()`) says "The connection to this game has ended. Reload the page." instead
  of "Reconnecting…". `stopped` became a ref so `send()` can read it. _Alternative:_ leave the
  board usable and let each action fail: rejected, every attempt showed a false "Reconnecting…".
- **#37's other part ("logged out elsewhere") needs nothing:** the backend closes with 4409 on
  logout; the renewal fails on the device that logged out (→ login) and works on the others.
- **Connection badge** shows only while connecting or reconnecting.
- **Not done:** the pending-move open item; the Next.js restructure (#46/#51) ports this flow.
- **Tests:** the socket URL has the game id; nothing is sent on `authenticated` (also after
  reconnecting); actions have no `gameId`; 1001 still reconnects after 1 s. For 4000 after a
  rematch (goes to the new game), 4000 after the window (result + "View in past games", no
  "Reconnecting…"), 4000 while waiting, 4404 (replay, or "No live game"), 4403 and 4429: the
  right screen and no new connection to the game even after every retry delay; hiding/showing
  the page after a final close doesn't reconnect. 4429 during a game: no move is even attempted,
  no Resign/Offer draw, the 1-minute warning; after a game: no Rematch, no warning; an action
  after a final close shows "has ended". `socketUrl` with and without `VITE_BACKEND_URL`, and the
  id is encoded.

## Step F26 — Clean-up before deployment (items 3–9 of the review)

- **A refused move no longer comes back on the board.** The pending move was dropped only
  while the refusal was "the latest error"; any newer game state hid that error and the move
  showed again. Now it checks the socket's last error directly (`LiveGame.tsx`).
- **WebSocket event logs removed** (`wsLog.ts`, its calls, its test mock): they were for
  development only.
- **Dead rematch code removed:** the "opened a game that already had a rematch" path and its
  "Go to the rematch" link. Since backend Step 54 the finished game is removed the moment the
  rematch starts, so it can't be opened again with `nextGameId` set; the page just moves on.
- **`GamePage.tsx` split** (was 790 lines, no behaviour change): the page keeps the HTTP join;
  the live game is in `src/game/live/` (`LiveGame`, `PlayerBar`, `GameOverPanel`,
  `GameControls` (draw, rematch), `GameHeaderButtons` (copy link, sound, connection),
  `LeaveWaitingGameGuard`, `useGameSounds`, `useOneShotActions`).
  _Alternative:_ keep one file with section comments.
- **"Server unreachable" is no longer "logged out".** A new session state `unreachable` (GET
  /me got no answer, or a non-401 error) shows "Cannot reach the server" with **Try again**
  instead of the login screen; only a 401 means "nobody". Shared by the login page, sign-up
  and every page that needs a login (`SessionPending.tsx`).
- **One check for a rejected session:** `isSessionRejected(error)` in `api/http.ts` replaces
  six copies of `error instanceof ApiError && error.status === 401`.
- **Copy link without a clipboard:** if copying fails (no clipboard on plain http, or refused),
  the link is shown selected in a box to copy by hand, instead of nothing happening.
- Tests: the two "server unreachable" login tests follow the new behaviour. No tests yet for
  the pending-move fix or the copy-link fallback (after approval).

## Step F25 — Tests follow the cookie session

- The 13 tests from before F21 now use the cookie model: the fake backend has a pretend
  session cookie (`loggedIn`: set by login/sign-up, cleared by logout, read by `GET /me`), and
  each request records `withCookies` (`credentials: 'include'`) instead of a token. The
  WebSocket tests expect only `enter_game` (no `auth` message). `npm run build` works again
  (`tsc -b` includes the tests).

## Step F24 — Short "game not found" message (backend Step 49)

- **`GAME_NOT_FOUND` now shows "No live game with this ID."** (user's call: too much to read).
  The old paragraph explained rematch windows and cleanups, which players don't need, and still
  said waiting games last 30 minutes (now 1 minute once the creator leaves, backend Step 47).
- A comment in `GamePage.tsx` said the same 30 minutes; fixed.

## Step F23 — Guest play removed and shelved (backend Step 46)

- **Only accounts play for now:** "Play as guest" (login screen and the invite's sign-up form),
  the "(guest)" labels, the guest header ("Leave"), the "past games are for accounts only"
  notes and the "moves are saved only between two accounts" note are gone. Guests come back
  later as one finished enhancement.
- **The removed pieces are kept in `_shelved/guest-module/`** (git-ignored; never committed or
  pushed): `originals/` has every changed file as it was before, `NOTES.md` says what to bring
  back.
- **Types follow the backend:** a player is `{ name }` (no `playerId`, no `kind`), `User` has no
  `id`, `GET /me` returns `{ user }`, past-games summaries have no `hasMoves`.
- `SecondaryButton` was removed (only "Play as guest" used it).
- Tests: the guest tests are removed. 13 older tests still fail: they expect the token in
  `localStorage`/`sessionStorage` and an `auth` WebSocket message, from before the cookie change
  (F21); to be fixed with the next frontend work.

## Step F22 — Access and refresh tokens (backend Step 36)

- **Renewal in `api/http.ts`, for every call:** a 401 `TOKEN_EXPIRED` → `POST /auth/refresh`, then
  the same call again; pages don't know about it. A refresh token works only once, so renewals
  never overlap: in one tab all calls wait for the same one, across tabs a browser lock (Web
  Locks) makes them take turns. Refused (401) → the caller logs out as before.
- The WebSocket closed with 4409 (access token expired) renews too, then reconnects.
- A login now lasts until 7 days without use.
- _Alternatives tried first:_ see backend Step 36 (an error asking to reload the page).
- The login form shows a field problem ("Enter a valid username or email") instead of the
  general validation message.

## Step F21 — Session in an httpOnly cookie (backend Step 35)

- **Decision (user's call):** no token in page code any more. The backend keeps it in an
  httpOnly cookie for users and guests; page scripts can't read it (XSS can't steal it).
- `api()` always calls with `credentials: 'include'` (needed when the backend is on another
  domain, F20) and no `Authorization` header; every `token` parameter and prop is gone
  (`games.ts`, pages, `CreateGameForm`, `useGameSocket`).
- **Session:** on page load `GET /me` decides (200 → user or guest, anything else → nobody).
  Login/signup/guest set the session from the response. `logout()` shows "nobody" at once and
  calls `POST /auth/logout` to remove the cookie. Nothing in localStorage/sessionStorage.
- **WebSocket:** the browser sends the cookie with the connection request; the hook no longer
  sends `auth` and waits for `authenticated` before `enter_game`. Close code 4408 is gone.
- **Changed behaviour:** one player per browser (the cookie is shared by all tabs; a guest
  lasts until the browser closes). Two tabs can no longer be two different guests: test a game
  alone with a private window or a second browser.
- Verified in the browser against the backend on another origin (see backend Step 35).
  Tests not updated yet (after approval).

## Step F20 — Backend on its own domain: `VITE_BACKEND_URL`

- **Decision (user's deployment):** frontend at `chess.kajalcyclestores.com`, backend at
  `chess-api.kajalcyclestores.com`. The page used to call `/api` and `/ws` on its own address,
  which only works when one domain serves both.
- **One build-time setting, `VITE_BACKEND_URL`** (`src/api/backendUrl.ts`): set → HTTP calls go
  to `<url>/<path>` (no `/api` prefix) and the WebSocket to `wss://<host>/ws`; unset → the old
  behaviour, so development through the Vite proxy is unchanged. `http.ts` and
  `useGameSocket.ts` take their URLs from there. `src/vite-env.d.ts` types the variable;
  `.env.example` documents it.
- **Backend:** no code change; it allows the frontend's domain with
  `CORS_ORIGINS=https://chess.kajalcyclestores.com`. Logins use a bearer token, not cookies,
  so cross-domain calls need nothing else.
- _Alternative:_ one domain with nginx forwarding `/api` and `/ws` (no frontend change, no
  CORS). Not chosen: the user wants the API on its own subdomain.

## Step F19 — `abandoned` removed (backend Step 33)

- No old data to support: the `abandoned` end reason (the old 3-minute inactivity rule) is
  gone from `GameEndReason` in `api/types.ts`, from `resultReason` ("stopped responding") and
  from its test. The backend no longer has it either.

## Step F18 — One "who am I" call: `GET /me` (backend Step 28)

- The backend replaced `GET /auth/me` and `GET /guests/me` with one `GET /me` for both kinds
  of token. It answers `{ kind: 'user', user }` or `{ kind: 'guest', guest }`: the same shape
  as the app's `Session`, so `restoreSession` just adds the token. New type `Me` in
  `api/types.ts`.
- `restoreSession` is now one helper, `check(storage, key)`, used twice (login token first,
  then the tab's guest token) instead of two copies of the same try/catch. Same behaviour:
  401 → the token is deleted; server unreachable → kept.
- Test stubs answer `/me` instead of the old URLs.

## Step F17 — New API URLs for your own games (backend Step 26)

- The backend moved the logged-in player's lists under `/me`: `/games/mine` → `/me/games`,
  `/games/mine/record` → `/me/stats`, `/games/history` → `/me/past-games`,
  `/games/history/:id` → `/me/past-games/:id`. `src/api/games.ts` calls the new URLs; the
  comments in `src/api/types.ts` and `YourRecord.tsx` and the test stubs match. The app's
  own page addresses (e.g. `/history`) are unchanged.
- Both projects changed together: the old URLs no longer exist on the server.
- **Names matched to the backend (its Step 27):** `listMyGames` → `listMyCurrentGames`,
  `getMyRecord` → `getMyStats`, type `PlayerRecord` → `PlayerStats`. The "Your record"
  heading and the `YourRecord` component are unchanged: "record" is the chess word players
  see on screen.

## Step F16 — Plain, short result messages (nothing said twice)

- **Problem (user):** the game-over panel said the reason three times. It had the title "NO
  FIRST MOVE WITHIN 60 SECONDS", then "You won", then "You won: White did not play the
  opening move within 60 seconds." The wording was also too technical.
- **Now** one short sentence of _why_ (`resultReason`), which never repeats who won:
  - the player who caused the ending is "You" or their color: "White didn't make a move.",
    "You resigned.", "Black ran out of time.", "White left the game.";
  - "Checkmate." and plain draw reasons: "Both players agreed.", "Stalemate: no legal moves
    left.", "Not enough pieces left to checkmate.", "The same position came up three
    times.", "50 moves without a capture or a pawn move.".
- **Where:**
  - game-over panel: headline ("You won" / "You lost" / "Draw") + the reason; the small
    uppercase reason title is removed;
  - status line beside the board: both in one line, "You won. White didn't make a move.";
  - past game's result box: headline + reason (title removed);
  - Past games list: the reason only (the Win/Loss/Draw badge already says the outcome).
- Removed: `reasonTitle`, `resultText` (replaced by `resultReason`).
- **No "Rematch is no longer available." message** (user's request): when the rematch window
  closes, the Rematch button just disappears from the panel and the side panel.
- Tests: gameText unit tests rewritten; page tests check that the panel says each thing once
  and that "didn't make a move" replaces the 60-second rule text. 129 tests.

## Step F15 — The New game form on a finished game's page

- **Decision (user's choice):** after a live game ends and the player clicks "View board",
  the lobby's **New game form** appears under the match result: choose White / Random / Black,
  then Create game. This saves the trip to the lobby.
- It replaces the side panel's "New game" link (which went to the lobby). Rematch stays,
  just above the form.
- The result panel over the board keeps its own "New game" link to the lobby (unchanged).
- Not on a past game's replay.
- The form is shared with the lobby (`components/CreateGameForm.tsx`), so both work the same:
  same color choice, same errors, and a rejected token logs out.
- _Tried first and reverted (misread request):_ a one-click "New game" with a random color.
- Tests: the form shows only after View board; choosing Black and creating sends `{ color:
'black' }` and opens the new game. 130 tests.

## Step F14 — Live game: no move list; after the end, the same replay as Past games

- **Decision (user's request):**
  - **during a game:** no move list (just the board);
  - **after the end, "View board":** the move strip and the step buttons appear under the
    board, exactly as in a past game's replay (the board, the highlighted last move and both
    clocks follow the step; the ← → Home End keys work);
  - **"Show result" removed:** the result stays in the status line beside the board, with
    Rematch and New game.
- The replay code is shared:
  - `game/replay.ts`: positions, clocks at a step, `useReplay` with the keys;
  - `game/MoveReplay.tsx`: the strip and the step buttons.
- The keys are active only after "View board". During a game they do nothing, so they
  can't change the board by accident.
- Also removed: the leftover "a move was taken back" sound (undo is gone, F11).
- Tests: no move list during a game; after View board the strip, steps and plain-English line;
  no Show result. The replay key test now waits until the key listener is attached (it failed
  once when the machine was busy). 129 tests.

## Step F13 — Replay: a move strip instead of the move list

- **Decision (user's request):** the replay's move list beside the board looked unprofessional.
  It is replaced by one **move strip** under the board.
- **The strip:**
  - one line in standard notation with move numbers (`1. e4 e5 2. Nf3 …`), scrolling sideways;
  - the current move is highlighted and kept in the middle; the strip scrolls smoothly as you
    step;
  - any move can be clicked;
  - soft fading edges show that there is more to scroll to.
- Under it, one line describes the current move in plain English ("White: Knight g1 to f3"),
  so the readable text from F5 is kept without the long list.
- The step buttons, arrow keys and the "Move N of M" counter are unchanged.
- _Alternatives:_
  - a two-column notation table (like most chess sites): still a tall panel beside the board;
  - notation only, no plain English: less clear for casual players.
- The live game page still has its own move list (not part of this request).
- Tests: the strip's text and move numbers, clicking a move, the plain-English line following
  the current move. 128 tests.

## Step F12 — Header navigation: Back button, Lobby link; page "Back to…" links removed

- **Decision (user's request):** one place to navigate, in the header. Removed the "Back to the
  lobby" / "Back to Past games" links from the game page (error), Past games, the replay
  (and its error), and Not found.
- **Back button (←), left of QuickChess:** goes to the previous page in this tab
  (`navigate(-1)`). If the page was opened straight from a link, there is no previous page
  (`location.key === 'default'`), so it goes to the lobby instead of leaving the site. It is
  shown when logged in, everywhere except the lobby itself (the home page).
- **QuickChess → the lobby** when logged in (it went to `/`, which redirected there anyway);
  logged out it still goes to the login screen.
- **"Lobby" link** next to "Past games", for users and guests.
- On a game nobody has joined yet, Back is caught by the existing leave guard (F8), like the
  browser's back button.
- _Alternative:_ Back always goes to the lobby. Rejected: that would just repeat the Lobby
  link, and from a replay you would expect Back to return to Past games.
- Tests: new `Header.test.tsx` (links, Back to the previous page, Back with no previous page →
  lobby, none in the lobby, none when logged out); the 3 tests that looked for the old links
  were updated. 127 tests.

## Step F11 — Undo (takeback) removed

- **Decision (user's call):** undo added more complexity than value; removed in both projects
  (backend Step 22).
- **Removed:**
  - the "Undo move (N s) · N left" button and the "You asked to undo…" / "Your opponent wants
    to undo…" Accept / Decline row under the board;
  - `takebackMsLeft` in `game/clock.ts`;
  - the socket actions `requestTakeback` / `acceptTakeback` / `declineTakeback`;
  - `takeback` / `takebackMsLeft` / `TakebackState` and the three messages in `api/types.ts`;
  - the takeback fields in the test `sampleGame`.
- The "attention" sound now plays only for a rematch offer from the opponent.
- The one-click guard (F10) now covers Offer draw and Rematch only.
- Tests: the undo tests (4 page tests, 1 countdown test, 1 double-click test) removed.
  122 tests.

## Step F10 — Undo, Offer draw and Rematch: one request per click

- **Problem:** a double click sent two requests. The server refused the second one (e.g.
  "You already asked to take back this move", `TAKEBACK_NOT_ALLOWED`), and the page showed
  that error even though the first request had worked.
- **Choice:** from the click until the server's next reply, the button is disabled and further
  clicks send nothing (`useOneShotActions` in `GamePage.tsx`). A "reply" is any new game state
  or any error newer than the click (so "not connected" also makes it usable again).
- The "waiting" state is derived from timestamps (click time vs `receivedAt` / `error.at`),
  with no timers or effects.
- **The server checks stay** as the real safeguard (two tabs, a slow network, a modified page).
- _Alternatives:_
  - only hide the error message when it is caused by a double click: the duplicate request
    is still sent, and the decision of which errors to hide gets fragile;
  - a fixed delay (e.g. 1 s) on the button: too short on a slow network, and annoying on a
    fast one.
- Resign and the Accept / Decline buttons are not included. Resign already asks to confirm,
  and Accept / Decline disappear as soon as the reply arrives.
- Tests: a double click on each of the three buttons sends one message; an error or a new
  state makes the button usable again. 128 tests.

## Step F9 — Switching tab or app during a game = away (activity check removed)

- **Removed "Are you still there?"**: the warning, the "I'm here" button, the automatic
  activity reports (`useReportActivity`, `still_here`) and `inactivityMsLeft` (backend Step
  21). An idle player just runs down their own clock.
- **Hidden page during an active game → the connection is closed on purpose**
  (`useGameSocket`, `visibilitychange`): switching tabs, minimising the browser, or on a
  phone moving to another app or the home screen. The server then counts the player as away:
  the opponent sees "White left the game. They lose in 60 s unless they come back.", and
  after 1 minute the game ends (`disconnected`). While hidden it does not retry.
- **Visible again → reconnects at once** (auth, enter_game, full state), which clears the
  countdown if within the minute.
- **Only while the game is active.** Not while waiting (the creator often switches app to
  send the link) and not after the end (the rematch window closes when a player leaves).
- Wording (user's choice):
  - while the opponent is away: "White disconnected. Waiting for them to reconnect… (45 s)".
  - the result: "You won: Black left the game." (title "Left the game"). The "did not come
    back within 1 minute" part was dropped: the countdown already said so.
- The rematch window is now 1 minute (backend Step 21); the "no live game" message says so.
- _Known limit:_ a second tab of the same player that stays visible keeps them "present"
  (the rule is about the player having the game open somewhere).
- Tests: hidden → closed and no retries; visible → reconnects with auth + enter_game; not
  while waiting or after the game. 123 tests.

## Step F8 — Leaving a game nobody has joined

- **While your game waits for an opponent, leaving asks first**: "Leave and cancel this game?
  Nobody has joined yet. If you leave now, the game is cancelled and the link you shared will
  stop working." Buttons: "Stay and wait" / "Cancel game and leave".
  - Covers the browser's Back button and every link out of the page (logo, header links).
  - "Cancel game and leave" → `DELETE /games/:id` (backend Step 20), then the navigation goes
    on. If the opponent joined at that moment (409 `GAME_NOT_WAITING`) the page stays and the
    game goes on; if the game is already gone, it just leaves; a network error is shown in
    the dialog.
  - The question disappears by itself if the opponent joins while it is open.
  - **Log out** is not held up: logging out ends the page at once (the game is left to the
    server's 30-minute clean-up).
- **Router change: `<BrowserRouter>` → `createBrowserRouter` + `<RouterProvider>`** (main.tsx;
  tests: `createMemoryRouter`). Blocking navigation (`useBlocker`) only works with this
  "data router". All routes stay in App's `<Routes>` under one `*` route, so nothing else
  changed. _Alternative:_ catch Back by hand (`popstate` + an extra history entry). Rejected:
  fragile, and links inside the app would need separate handling.
- **Closing the tab or reloading can't show this dialog**: browsers only allow their own
  generic "Leave site?" prompt, and a reload must not cancel the game. Not added: such a game
  is removed after 30 minutes if nobody joins.
- Tests (GamePage.test): Back asks, Stay, Cancel and leave (DELETE sent with the token, then
  the lobby), the logo asks too, 409 → stays, network error shown, Log out not blocked, no
  question once the opponent joined. 122 tests.

- **The check warning is only for the player in check.** Before, the player who gave check
  also saw a red "Check! Black to move." Now: in check → red "Check! Your king is attacked.
  Your move."; the one who gave check → the normal "Black to move." (`youAreInCheck` in
  gameText.ts). The check sound still plays for both (it marks the move itself).

- **Clearer wording for the two "absent player" endings** (they are different rules):
  - `abandoned` (still connected, no move or activity for 3 minutes, no answer to "Are you
    still there?") → title "Stopped responding", "You won: White stopped responding (inactive
    for 3 minutes)." Before: 'did not respond to "Are you still there?"' — it described the
    mechanism, not what happened.
  - `disconnected` (connection closed, not back within 1 minute) → "You won: Black
    disconnected and did not come back within 1 minute."
  - _Rejected:_ calling both "disconnected": an inactive player's connection was open, so it
    would be wrong (e.g. a tab left in the background).

## Step F7 — Tests for F5 and F6 (after approval)

Same approach as F4: the whole app rendered at an address, a fake backend (fetch) and a fake
WebSocket; tests check what the user sees and what is sent.

- **`src/pages/PastGames.test.tsx`** (new):
  - the list: one row per game (outcome, opponent, result sentence, moves) linking to the
    replay; "Showing X–Y of N"; no page buttons when it fits on one page.
  - filters: ask the server for that result from page 1; the chosen one is marked.
  - pages: first, last and the pages around the current one; Next/Previous; the request
    follows the page. Empty list, empty filter, a page past the end, a server error.
  - a guest: the "accounts only" note, nothing requested.
  - the replay: opens on the final position (result, players, final clocks); step buttons,
    ← → Home End, clicking a move; the clocks follow the moves; a game against a guest and a
    0-move game show the right note; someone else's game → "not in your past games".
  - The step position is checked through the "Move N of M" label and the highlighted move,
    not through the board's internal markup (that belongs to react-chessboard).
- **`GamePage.test.tsx`**: "Offer draw" disabled before the first move; the closed rematch
  ("Rematch is no longer available.", no Rematch button); a dead game link that is one of
  your saved games opens the replay without a WebSocket.
- **`LoginPage.test.tsx`**: the invite note (and its absence without one); "Play as guest"
  from a game link → that game; any other page → lobby after login; from a game link the
  sign-up form keeps the invite and leads to the game; "Play as guest instead" there.
- **`LobbyPage.test.tsx`**: Past games is linked only from the header.
- 111 tests (25 new).

---

## Open items

- The zod schemas mirror the backend's types by hand (F30); a change there must be copied here (until #39).
- Production: the API is on its own subdomain (`NEXT_PUBLIC_BACKEND_URL`, F20, F28); nginx serves `dist/`.
- One account = one player: to test both sides alone, use two accounts in two browsers (or a
  normal and a private window).
- Guest play is shelved (F23): to be redesigned and rebuilt from `_shelved/guest-module/`.

## Step F49 — "You signed in on another device" (GitHub issue #143, backend #163)

The backend keeps one device per account: signing in ends the account's other sessions. The old
device hears it as `401 SIGNED_IN_ELSEWHERE` (HTTP) or a socket close `4409` with the reason
"Signed in on another device".

- **Told, not just logged out.** The session's "nobody" state carries `signedInElsewhere`, and
  the login screen says so. Otherwise a player mid-game sees an unexplained login screen and
  thinks the app broke. _Alternatives:_ a toast (gone before it is read); a dialog over the game
  (the game is already gone from this device).
- **No renewal on that close.** A `4409` normally means "renew, then reconnect"; with this reason
  renewing can only fail, and trying would show "Reconnecting…" first. The reason text is the
  backend's documented close reason (its `CLOSE_REASONS`), the only place the socket says why.
- **Cookies removed too** (`POST /auth/logout`): the backend's 5-minute session cache cookie
  could otherwise still pass a few requests.

## Step F50 — Auth and lobby as feature modules; the session is a query (GitHub issue #49, part of #45)

- **Folders:** `features/auth` (session, login, sign-up, header) and `features/lobby` (forms, current
  games), imported only through their `index.ts`. The routes move out of `App.tsx` into
  `routes.tsx`. Game, past games and the live game follow in #50 and #51.
- **The session is the `authKeys.me` query.** A 401 is an answer ("nobody"), not an error; only no
  answer is an error ("unreachable"). No retries and never stale: it changes only by logging in or
  out, or a 401 anywhere. _Alternative:_ keep the hand-written state (it worked, but it was the last
  server data outside TanStack Query).
- **Switching player drops the cache.** Logging in, out, or a rejected session removes every other
  cached query, so the next player never sees the last one's games, even for a moment.
- **A game is joined once.** The lobby still joins over HTTP (so "game full" shows in the lobby),
  then hands the answer to the game page in the router state; the game page uses it instead of
  joining again. The state is checked with zod, used only for its own game id and only for 30 s,
  because the router state survives a reload. _Alternative:_ the lobby only checks the id format
  and the game page joins (one request, but errors would show on the game page, not the lobby).
- **One navigation after login.** The login and sign-up screens no longer navigate themselves: the
  session becoming a user renders their `<Navigate>`. Two navigations (as before) remounted the
  lobby once the session updated synchronously.

## Step F51 — Game history as a feature module (GitHub issue #50, part of #45)

- **Folders:** `features/game-history` (Past games, the replay page, your record). The pure game
  logic (replay positions and clocks, move and result texts) and the move strip move to
  `entities/game`: the live game uses them too, and a feature can't import another's insides.
- **Queries:** the list, one past game and the record. The list and the record are asked again
  on each visit (`staleTime: 0`): a game may have just ended, and showing the record without it
  would look wrong. A saved game never changes (`staleTime: Infinity`).
- **Paging keeps the list.** The next page loads behind the current one (dimmed, `aria-busy`),
  instead of a spinner each time (`keepPreviousData`). _Alternative:_ the old spinner (it made the
  page jump on every page change).
- **401s go through the query client**, which logs out (shared/api/queryClient.ts); the pages no
  longer call `logout` themselves.

## Step F52 — The live game as a feature module; the connection without React (GitHub issue #51, part of #45)

- **Folders:** `features/live-game` (the game page, its views, the leave guard, sounds). The board,
  piece labels and clock maths move to `entities/game`, shared with the replay. `src/game/`,
  `src/game/live/` and `src/components/` are gone.
- **`GameSocketClient`:** the connection's rules (reconnects, close codes, renewal, the hidden-page
  rule, message checks) in a class with typed events and no React; `useGameSocket` only turns
  the events into state. It takes its dependencies (WebSocket class, renewal, visibility, "is the
  game active") as options, so its 22 unit tests run on a fake socket with fake timers.
  _Alternative:_ keep it all in the hook (it worked, but every rule could only be tested
  through React).
- **`useLiveGame`:** the screen's logic (shown-before-confirmed move, refused actions, clocks and
  countdowns, review, sounds, the rematch's navigation) out of `LiveGame.tsx`, which now only
  lays it out (`ConnectionNotices`, `ResignControl`).
- **Resign while a draw offer arrives:** the open "Resign this game?" closes, and no longer opens
  again by itself once the offer is answered: a question the player didn't ask again shouldn't
  reappear.
- **Not done here:** the join stays a plain call (a TanStack mutation adds nothing to one request
  on page open). The browser's own "Leave site?" prompt on reload or closing the tab is left out
  for now: it would also ask on every reload during a game (a normal way to reconnect), and
  Playwright dismisses it, which would cancel the end-to-end reload test. To decide separately.

## Step F53 — Bot games: models, calls, queries and messages (GitHub issue #58, part of #9)

- **Built against what the backend has now** (backend #62, #94): the catalogue, starting a game,
  takebacks, the `bot`, `takebacks`, `assisted` and `hintsUsed` fields, `aborted`, and the
  opponent filters. Characters (backend #141) and hints (backend #142) are not in the API yet, so
  their models wait for those issues.
- **Every bot game is 10+0 for now** (`BOT_TIME_CONTROL`): the app sends it on every start and
  offers no choice. The server accepts only 10+0 too.
- **One real player:** a game can't be computer against computer. Every answer that says your
  side (join, start, `game_state`, lobby lines, past games) is refused when the bot plays your
  side, and reported like any other wrong answer (`INVALID_RESPONSE`). The server enforces the
  same rule on its side.
- **New fields have defaults** (`bot: null`, `takebacks: 0`, `assisted: false`, `hintsUsed: 0`):
  the app keeps working against a server from before bot games, and a game between two people
  looks the same as before. _Alternative:_ required fields (stricter, but an older server would
  break every game screen).
- **`ApiError` keeps `details` and `Retry-After`:** `BOT_GAME_LIMIT` needs the game to continue,
  and `BOT_BUSY` the wait. `details` stays unchecked in `ApiError` and is read with a schema
  where it's used (`botGameInProgress`).
- **The record** on Past games is against people (`stats('human')`, as before); the record
  against the computer comes with the history screens.

## Step F54 — Play vs computer: the lobby card and the setup (GitHub issue #59, part of #9)

- **The lobby card** shows only when `GET /bots` says bot games are on; nothing when it fails
  (the lobby works without it), a quiet placeholder while it's asked. A bot game in progress turns
  it into Continue (one at a time, backend #62).
- **No time-control picker** (#14): every bot game is 10+0 for now, so the setup says "10 minutes
  per player" and the app always sends 10+0. The picker comes back with #14.
- **Level cards, not characters:** the character picker (#127) needs characters from the server
  (backend #141, not done yet).
- **Native controls:** the levels and colours are radio inputs (arrow keys, screen readers),
  Advanced is a `<details>`, the Elo and think time are range inputs with `aria-valuetext`. The
  UI kit has no radio group or slider yet; these can move there when a second screen needs them.
- **Advanced replaces the level** through a checkbox ("Use an exact strength instead of a level"):
  it disables the level cards, and turning it off goes back to the level chosen last. The steps
  (50 Elo, 100 ms) are the app's: the catalogue gives ranges only.
- **Remembered settings** (`quickchess.botSettings`) are checked with zod and against today's
  catalogue; a stale level or range falls back to the first level, keeping the colour. They are
  saved only when a game starts.
- **Refusals:** `BOT_BUSY` counts down from `Retry-After` (30 s without one), and Start becomes
  Retry, enabled at zero. `BOT_UNAVAILABLE` asks for the catalogue again, so the setup and the
  lobby card close. `VALIDATION_ERROR` goes next to its field. `429` says too many games were
  started. A rejected session logs out (the query client, as everywhere).

## Step F55 — The game against the computer (GitHub issue #60, part of #9)

- **The live game, not a second screen:** a bot game is `LiveGame` with `game.bot` set. The bot
  parts are in `ui/BotGameParts.tsx` and the logic in `useLiveGame`, so clocks, moves, resign and
  the leave guard stay the same code.
- **Thinking** = the computer's turn, or your move on its way (its reply follows). A polite live
  region that is always there in a bot game, so screen readers read it when it changes.
- **Draw offers:** the computer answers itself. A decline is seen as your offer going away while
  the game goes on; Offer draw then waits 10 plies (the server's `DRAW_REPEAT_PLIES`: it would
  decline at once), with the reason as the button's title. Kept in the page: after a reload the
  block is gone, and the server still declines at once.
- **Take back** sends one request per click (like Offer draw), works while the computer thinks,
  and `Backspace` does it when the board has focus (the board is focusable in bot games only).
- **Away:** 5 minutes in a bot game (`BOT_AWAY_LIMIT_MS`: the backend's `BOT_ABANDON_TIMEOUT_MS`
  default; the catalogue doesn't give it), in the connection notice, the leave question and the
  note after coming back (shown until the next move). The computer is never shown as away.
- **Result panel:** Play again (the same settings: the remembered ones when they are this game's,
  so "Random" stays random; else rebuilt from the game), Change settings (the setup, filled in
  with this game), Review (the board and move strip). No rematch. Play again handles refusals
  like the setup (`useStartBotGame`, shared). Aborted: the reason and "Sorry!"; takebacks: "not
  counted in your record".
- **Not shown in a bot game:** the presence dot, the disconnect countdown, the copy-link button
  (the link is of no use to anyone else) and "or you lose" for the opening move (a missed opening
  move aborts a bot game).
- **Later, with #127 and #128:** the character in the opponent bar, and Hint next to Take back.

## Step F56 — Bot games in Past games, the replay, the record and the lobby (GitHub issue #61, part of #9)

- **The opponent filter** (All / People / Computer) is a second button group next to the result
  filter, kept in the address as `?opponent=human|bot` (`all` is left out, like `result`). A new
  filter starts at page 1; an unknown value means All.
- **The computer's label** is built from its level and Elo (`botLabel`): "Stockfish · Level 5
  (≈1650)", "Level 8 (full strength)", "Stockfish · Elo 1800" for a custom strength. The backend's
  `name` ("Stockfish · 1800") doesn't say which kind it is. One helper and one `ComputerIcon` (in
  `entities/game`) serve the live game, the list, the replay and the lobby.
- **Badges:** **Assisted** (takebacks or hints) replaces a takebacks-only badge, as the epic's
  22 Dec update says; the backend's `assisted` flag decides. Aborted games already show
  **Aborted** as their outcome. The replay also says why a game doesn't count: what was used ("2
  takebacks and 1 hint"), or that it was aborted.
- **The record** is two cards, vs people and vs computer, each asked for on its own
  (`/me/stats?opponent=`): one failing hides only its card. A card shows once it has a counted
  game, and the "don't count" note shows with the computer card.
- **The lobby:** an active bot game in "Your current games" shows the computer's label and
  "Continue →" (the whole row is the link, so the label is hidden from screen readers).
- **Later:** the character's name and avatar in the list (#127), and Analyse on every replay (#130).

## Step F57 — Docs and the Stockfish credit for games against the computer (GitHub issue #62, part of #9)

- **Where the credit is:** under the Play vs computer setup, where the engine is chosen, and in
  a **Credits** section of the user guide (linked from it). The app has no footer or about page,
  and adding one to every screen for this wasn't worth it. It names the engine as the server
  reports it ("Stockfish 17"), and links the project, the GPLv3 licence and the source code. It
  shows even while bot games are off.
- **The on-device engine** (#129) adds its own line to the same credit when it lands.
- **Docs describe what ships:** levels, Advanced, takebacks, draw answers, the 5-minute away
  rule, aborted games and the separate record. Characters, hints and analysis are documented
  with their issues (#127, #128, #130), not ahead of them. The PRD's open decisions are now
  answered, and BOT-1…BOT-8 link to their issues.
- **The end-to-end tests** moved to the E2E repo (QuickChess_E2E #14), as the epic's update says.
- **Where the options come from:** every level, range and label in the setup comes from
  `GET /bots` (backend `engine/strength.ts`); the docs' level table copies it for readers. When
  the backend's levels change, this page changes in the same pull request.

## Step F58 — Hints in bot games (GitHub issue #128, part of #9; backend #142)

- **The server decides and counts.** The hint button shows `game.hintsLeft` from the server, and
  the hint arrives as its own `hint` message after the `game_state` that counts it. An older
  server without `hintsLeft` (null) gets no button, rather than one that always fails.
- **A hint belongs to one position.** The socket client stamps each hint with the position of the
  last `game_state` (moves played and takebacks, the backend's own token). It is shown only while
  that is still the game's position, and not while your own move is on its way, so it disappears
  when you move or take back. Counting moves alone wasn't enough: a takeback and two new moves give
  the same number of moves in a different position.
- **One request at a time:** from the click until the hint or an error, the button shows a
  spinner and is disabled; a dropped connection ends the wait (that answer won't come). It is also
  disabled while a hint is shown: asking again in the same position would spend a hint on the
  same move.
- **The first-use question** is asked only while the game still counts (not assisted yet): once
  a takeback or hint has been used there is nothing left to warn about. "Don't ask again" is a
  device setting (`quickchess.hintNoConfirm`), like Sound and Vibration.
- **Hint errors sit next to the button**, in the same polite live region that reads the hint out,
  instead of the general error box: they're about that button. `HINT_NOT_AVAILABLE` keeps the
  server's message (it says why: busy, position changed, unavailable); with
  `details.retryable` a **Try again** button appears, and the count isn't touched.
- **Colours:** the hint is a blue arrow and blue outlined squares, next to the amber fill of the
  last move: blue and amber stay apart in every common kind of colour blindness, and an outline is
  a different shape from a fill. The board's colours are the same in every theme.
- **Assisted** shows on the game screen (next to the game's name) once a takeback or hint was
  used, and the result panel says "Assisted game: not counted", with the takebacks and hints.
  The badge moved to `entities/game`, since the live game and the saved games both show it.
  The saved game's `hintPlies` is in the schema; the replay doesn't mark those moves yet.

## Step F59 — The end of a game: no rematch; View board opens the saved game (GitHub issue #166, Quick-Chess/QuickChess_Backend#177)

- **Why:** the server will hold only waiting and active games. A game's connection closes when it
  ends (`4000`), and a finished game is read only from the database. Rematch ran over that
  connection during a 60-second window, so it is removed instead of rebuilt on the old rules
  (backend story #177). The backend part follows this one: the page works with today's backend
  (its window simply closes the socket later) and with #177's.
- **The result panel (a game between people):** the result, **View board** and **Back to lobby**.
  View board opens `/past-games/<id>` from the database; a click on the dark area around the
  panel, Escape and the Android back button do the same. No New game button: Back to lobby is
  where games start. Bot games are unchanged (Review, Play again, Change settings).
- **Past games is a plain page:** one request however it is opened (the list, View board, a
  finished game's `/game/<id>`): saved → the replay; `404` → **"Game not found. Try refreshing the
  page."** Other errors follow the app's query rule (`shared/api/queryClient.ts`: retried when the
  server can't be reached or answers 5xx). The backend saves a game in the background, so a click
  in the first moment after the end can meet it unsaved; the message says what to do, and a
  refresh opens it. **No retry for that moment:** a first version asked once more after 1 second
  (router state `JUST_FINISHED`); the review removed it (it also replaced the 5xx rule, so a
  network error got no retry), as the save nearly always finishes before the click.
- **A finished game's `/game/<id>`** (a reload after the end, a link opened later): the join
  answers `GAME_NOT_FOUND` (or the socket `4404`), and the page goes straight to `/past-games/<id>`
  with the same rule. It used to ask Past games itself first; now that page does it.
- **Removed:** `RematchControls`, the rematch messages (`offer_rematch`, `accept_rematch`,
  `decline_rematch`), the rematch sound, the move to `nextGameId`, the review state and the New
  game form under the board for games between people, `rematch` and `rematchOf` in the live
  game's schema, `inRematchWindow` in insights (never shown), the `NOT_ALLOWED_IN_BOT_GAME` text
  (only a rematch in a bot game got it) and the "60 s rematch window" figure in the docs.
  The schemas drop fields they don't know, so today's backend still parses.
- **Kept:** `rematchOf` in saved games and the insights' rematch rate: old games keep their data
  (backend #177 keeps the column).
- **Known gaps (backend #177):** a game saved under another id (backend #89), or a save that
  failed, ends on "Game not found. Try refreshing the page." for good. Only the two players can
  open a finished game.
- **Escape** reaches the panel only when the focus is in it (unchanged from before): right after a
  move the focus is on the board. Not changed on purpose: the Android back button sends its Escape
  to the panel itself, and that is the case that matters.
- **Live check** (both servers locally, a browser against a scripted opponent): the panel shows
  View board and Back to lobby; a click beside the board does nothing, on the dark area opens the
  saved game; the opponent got the last `game_state`, then `4000`; a finished game's `/game/<id>`
  opens its replay; an unknown id asks once, from `/game/<id>` and from `/past-games/<id>`, then
  shows the message.
- **Tests:** the panel's buttons (View board and the Back to lobby link only); the dark area opens
  the saved game, a click inside the panel doesn't; Escape on the panel; a saved game opens after
  one request; not saved → the message after exactly one request from View board, from
  `/game/<id>` (the join or `4404`) and from the list or a link; a `503` is retried twice (the app's
  rule, `renderApp`'s `appRetries`) and then shows "Could not load the game. Please try again."
- **Step number:** F58 is taken by the open PRs #164 and #162; whichever merges later renumbers.

## Step F60 — Sign-in through better-auth (GitHub issue #123, epic Quick-Chess/QuickChess_Backend#138)

- **Which client:** the existing `ApiClient`, not better-auth's own client (user's choice). It
  already has everything the app relies on: the 20 s timeout (#93), the Home Screen header (#106),
  zod checks of every answer, the 426 "update the app" handling (#76) and `fieldErrors`. better-auth's
  client would be a second way to call the backend, with its own errors and none of those.
  _Alternative:_ better-auth's client with its username plugin: rejected for that reason; no
  client plugins are needed (passkeys and the admin area come with their own issues).
- **Routes:** sign-in `POST /api/auth/sign-in/email` when the login is an email address (the
  backend's email rule, copied in `authApi.ts`: a username like `a@b` is allowed, so "contains @"
  is not enough), else `/sign-in/username`; both after trimming and lowercasing, as the backend
  compares them; the password is sent as typed. Sign-up `/api/auth/sign-up/email` (`name` = the
  username); sign-out `/api/auth/sign-out` with keepalive (#112). Who is signed in still comes
  from `GET /me`, so the session context is unchanged. `readErrorBody` reads both error bodies:
  the backend's `{ error: { … } }` and better-auth's unwrapped `{ code, message, details }`;
  anything else (a proxy's HTML page, a body without a code) is `NETWORK_ERROR`.
- **Error codes as better-auth sends them** (checked live): a taken username `400
USERNAME_IS_ALREADY_TAKEN`, a taken email `422 USER_ALREADY_EXISTS_USE_ANOTHER_EMAIL` (the only
  one emitted, so the only one handled), `PASSWORD_TOO_LONG` under the password, field problems
  from `VALIDATION_ERROR`'s details (backend #172). Login shows the server's message ("Invalid
  username or password" / "Invalid email or password"; a too-short username: "Username is too
  short"), no longer the wrappers' single "Invalid login or password".
- **No renewal:** better-auth renews a session as it is used. The `ApiClient`'s retry on `401
TOKEN_EXPIRED`, `renewSession()` and its `navigator.locks` lock are gone; any 401 means sign in
  again. On `main` the renewal already ended at the login screen, because `/auth/refresh` always
  answers 401 since backend #131: what the player sees is unchanged, one wasted request less.
- **Game connection, close code `4409`** (renamed `SESSION_ENDED`): the session ended (signed
  out, signed in on another device, ended by an admin, suspended; a session that only runs out
  never closes a game connection, backend #177). → the login screen at once, never a reconnect
  (it would be refused with 4401); with "Signed in on another device" the login screen says so
  (user's choice: no extra note for the other reasons). Every other reconnect rule is unchanged
  (1 s, 2 s, 4 s, 8 s, then 10 s; 1011).
- **Removed** (user's choice): `forgetOldRefreshToken`, `shared/native/secureStorage.ts` and the
  `capacitor-secure-storage-plugin` (package and its two generated Gradle lines, edited by hand:
  `cap sync` needs Node 24). The installed app is updated before better-auth is complete, so no
  old app needs it; `android/native-level` stays (nothing new relies on the APK). `package-lock.json`
  regenerated with npm 11 (the version CI and the reviewer use), so the only change is the plugin.
- **Not in this step:** View board and the end of the rematch were first part of this PR; they
  went into #166 (Step F59) with backend #177, and this PR was rebuilt on that `main`.
- **Live check:** both servers locally, fake accounts: sign-up field errors, sign-up, reload
  keeps the session, log out, a game open while the same account signs in from a second client
  (the page went to the login screen with the note), wrong password, email sign-in with spaces
  and capitals.
- **Tests:** the existing tests now use the new routes and codes (a helper `authErrorBody` for
  better-auth's body); the renewal tests became "a 401 is passed on, no retry" and "4409 → login,
  reason kept". From the review: `authApi.test.ts` (which route and body for an email, a username,
  either typed with spaces and capitals, `a@b` and `alice@localhost` as usernames; the password
  untouched; an answer without the user → `INVALID_RESPONSE`; sign-up's `name`; sign-out's
  keepalive), both error bodies and the non-error ones in `ApiClient.test.ts`, a used email and a
  too-long password under their fields, and an email sign-in through the login screen. Checked
  by breaking the code: without the trim/lowercase, or with "contains @" as the email rule, tests
  fail.
- **Known and planned** (not gaps of this step): the backend's `/auth/*` wrappers and the E2E
  API tests on them go in backend #161 once this is deployed; one waiting and one live game per
  player, the popups and opening the live game after sign-in on another device:
  Quick-Chess/QuickChess_Backend#175 first, then #163.
- **Step number:** first written as F58; renumbered F60 when this PR was rebuilt on a `main`
  that has F59 (#166), since #162 still holds F58.

## Step F61 — Bot characters: faces, the picker and the opponent's identity (GitHub issue #127, part of #9; backend Quick-Chess/QuickChess_Backend#141)

- **Artwork: original SVG, drawn in code.** Nine faces (8 characters and Custom) plus a neutral
  computer face, as a few shapes each on a 64 × 64 grid in `entities/game/ui/botAvatarArt.tsx`.
  One vector serves every size (24–160 px); no image files, nothing to download. Rights and the
  style rules: docs/dev/bot-avatars.md. _Alternative:_ commissioned PNG/SVG files: not needed to
  ship. A commissioned set can replace the entries later, by key.
- **In `entities/`, not `features/bot/avatars/`** (the issue's path). The face shows in the live
  game, Past games, the replay and the lobby as well as the picker, and parts shared by several
  features belong in `entities/` (AGENTS.md). `ComputerIcon` is gone: the neutral face replaces
  it, and still answers to the name "Computer" for screen readers.
- **Chosen by key, never by name.** A setup card uses the catalogue's `avatarKey`; a game uses
  its bot's `characterId` (the backend makes them the same string). An unknown key gets the
  neutral face, so a new backend character never breaks the app.
- **The remembered choice stays a level.** `quickchess.botSettings` keeps `{ kind: 'level' }`:
  each level has exactly one character, and a level's number is stable while a character can be
  renamed. Old saved settings keep working. `toRequest` sends the level as its character's id
  (`{ characterId }`) when the catalogue has one, because the backend keeps `level` for one
  release only. Play again uses the catalogue's characters, or until it has answered, the game's
  own character.
- **An older server** (no `characters` in `GET /bots`): the plain level cards, as before, and
  `{ level }` requests. The catalogue's `characters` defaults to `[]`.
- **Custom is a card too.** It turns on Advanced's exact strength (which then opens); choosing a
  character turns it off. The picker is no longer disabled while Advanced is on, so you can always
  get back to a character from it.
- **Screen readers:** each radio's name is "Vera, Level 5, about 1650 Elo" (not the card's
  whole text) and the tagline is its description. "About" is a separate button next to the radio,
  so reading a bio never changes the choice.
- **Headlines name the character:** "You beat Vera!" / "Vera wins" in the result panel and the
  replay (`botResultHeadline`); a draw or an aborted game reads as in any game. A game from
  before characters says "Stockfish".
- **Motion, only for `motion-safe`:** the picker's cards come in one after another; on the
  result panel the opponent's face nods when it won and sinks (and greys) when it lost; the
  opponent bar's face pulses while it thinks. With reduced motion there is none of it, and the
  words ("Vera is thinking…") say the same.
- **No axe check:** the repository has no axe library, and adding one is a new dependency. The
  tests check the roles, names and descriptions instead.

## Step F62 — Stockfish on the device for analysis: the engine, its worker and its licence (GitHub issue #129, part of #9)

- **Stockfish.js 19.0.2, lite single-threaded**, vendored in `public/engine/19.0.2/` (1.9 MB),
  copied unchanged from the npm package `stockfish@19.0.2`, with the SHA-256 of each file in
  `engineFiles.ts` (checked by a test). _Not taken:_ the npm package as a dependency (205 MB of
  builds, for two files); the full network (94 MB); a multi-threaded build (needs cross-origin
  isolation headers on Amplify and in the Android WebView; a later option behind
  `crossOriginIsolated`).
- **The engine code stays out of the main bundle:** `StockfishEngine` comes in only through
  `loadDeviceEngine()`'s dynamic import, and the engine files are fetched only when the worker
  starts. Checked on this PR: the scripts `index.html` loads are 576,763 bytes, as on `main`;
  only the docs chunk grew (422 bytes: the user guide's credit), and no chunk holds the engine code.
- **A typed `DeviceEngine`:** `analyse(fen, options)` returns a promise of the final result and
  streams through `onUpdate` (rather than an async iterator), with an `AbortSignal` to cancel.
  Evaluations are always from White's side. One search at a time; a cancelled search's `bestmove`
  is awaited before the next is sent (UCI's rule), so late lines never mix positions.
- **Watchdog:** 15 s without an answer during a search (plus its time limit), 3 s without
  `bestmove` after `stop`, or 10 s to start: a new worker, the search once more, then
  `EngineUnavailableError`. The screen shows "Analysis isn't available on this device" and the
  reason is logged once per page load.
- **Device budget:** weak = ≤ 4 cores, ≤ 2 GB, or Android with ≤ 4 GB → depth 12, 0.4 s, one line;
  otherwise depth 18, 1 s, three lines (#130 may tune them). **Battery saver** isn't reported by
  any browser: low (≤ 20 %) and not charging, from the Battery API where it exists, pauses
  analysis instead. A hidden page stops the running search too.
- **Offline:** the service worker caches `/engine/<version>/` on first use, in its own cache that
  new builds keep (1.9 MB isn't downloaded again on every deploy) and a new engine version
  replaces. The Android app has the files in the APK.
- **Licence (GPLv3, distributed to players):** `COPYING.txt` and a README with the exact source
  links ship next to the files; credit in THIRD_PARTY_NOTICES.md, the README and the user guide's
  Credits; the engine stays a separate program in a Web Worker that we talk to over UCI messages,
  unmodified, our code not linked into it. **Confirmed by the maintainers on 25 Dec 2026**, as the
  issue required before release.
- **Tests never load WebAssembly:** `StockfishEngine` is tested against a scripted UCI worker
  whose lines are the real engine's output; `FakeDeviceEngine` answers scripted results for
  screens (#130). The real engine was checked in Chromium (start ~0.2 s, a queued and a cancelled
  search, MultiPV 3) and offline from the service worker's cache.

## Step F63 — Post-game analysis: graph, classifications, accuracy and key moments (GitHub issue #130, part of #9)

- **A screen of its own, `/past-games/:gameId/analysis`**, loaded lazily (like Insights), from
  "Analyse this game" on every replay and "Analyse" on a bot game's result panel (and after
  Review). It reads the saved game (the replay's query); a 404 is asked again twice, a second
  apart, because a game that just ended may not be saved yet. Human games too: the analysis
  costs the server nothing.
- **Win chance and accuracy: Lichess's published formulas.** Win chance from centipawns by its
  logistic curve (cp clamped to ±1000; a mate is 100 % or 0 %), move accuracy from the win chance
  lost (100 % for nothing lost, ~64 % for 10 points). _Simplified:_ a player's accuracy is the
  plain average of their moves' accuracies (Lichess weights by volatility and mixes in a harmonic
  mean); it is easy to explain on the screen, and the explainer says exactly this.
- **Classifications by win chance lost:** Best = the engine's own move; Excellent < 2 points,
  Good < 5, Inaccuracy < 10, Mistake < 20, Blunder ≥ 20. **Book** = one of the first 10 moves,
  every earlier move Book too, among the engine's top 3 lines (asked for in those positions)
  and losing under 5 points: there is no opening database (the issue's choice). Key moments:
  moves losing 10 points or more, the 5 largest, in game order.
- **Budget per position:** depth 14 or 0.3 s (whichever first), depth 10 or 0.15 s on a weak
  device (#129's rule), depth 18 or 1 s for "Re-analyse deeper". Measured in Chromium on this PR
  with a 60-move game (121 positions): 9.1 s, and 51.5 s with Chrome slowing the CPU 4× (a stand-in for a phone; a real
  mid-range phone still needs measuring). Finished positions (mate, stalemate, draws) are worked out with
  chess.js; the engine has nothing to say about them.
- **One effect run per position:** the finished search re-renders the screen, which starts the
  next one. Stop, leaving, a hidden page or a low battery just end the effect (its `AbortSignal`);
  Continue and coming back start where it stopped. Results show as they arrive.
- **Cache: IndexedDB** (`quickchess-analysis`), keyed by game, engine version and budget, written
  when a run completes. Opening checks the deep run first, then the quick and light ones. Any
  storage failure only means "run again". _Not taken:_ localStorage (5 MB, synchronous, shared
  with the settings).
- **The graph is SVG drawn here**, not the Insights chart library (which would load with it):
  White's win chance as an area, the middle line, the current move, markers on mistakes and
  blunders, and a tap target per position. For screen readers it is an image described by the
  key moments list; the move list's buttons and the verdict (a polite live region) say each
  move's classification.
- **Never colour alone:** each classification has a symbol (▤ ★ ! ✓ ?! ? ??) and its word; the
  colours are the 300 steps, at least 4.5:1 on the panel and the page (a test checks). The app
  has one (dark) theme.
- **The best-move arrow** is the engine's best move in the position shown (the hint's blue arrow,
  #128); the verdict names the better move for the move that led there ("Best was Nc3").

## Step F64 — No draw offers against the computer (GitHub issue #171, part of #9)

- **The maintainer's call:** the bot accepted a draw only in a level endgame (backend #61), so in
  nearly every game "Offer draw" just said "declined". Draws by agreement are gone from bot games;
  the backend refuses the three draw messages there (`NO_DRAW_IN_BOT_GAME`, backend #185).
- **Not rendered at all** in a bot game (not disabled with a reason): a control that can never do
  anything is noise, and Resign is right there. Automatic draws (stalemate, repetition, 50 moves,
  too few pieces) still end bot games, with the usual result panel; the user guide says so.
- **Removed with it:** the "… is considering…" / "… declined the draw." texts and the 5-move wait
  after a decline (`drawBlockedPlies`, `drawDeclinedNow`, `BOT_DRAW_REPEAT_PLIES`).
  `NO_DRAW_IN_BOT_GAME` has a message, for a tab opened before the deploy.

## Step F65 — Play vs computer in the Android app (GitHub issue #131, part of #9)

- **The same screens, no app-only code paths.** Bot games already used the session cookie (#136), the leave guard, the away handling (`appStateChange`), the back-button rules and the haptics. The review found nothing web-only on the bot paths.
- **Back from away now says what happened.** The old note was keyed to the moves at the moment the connection returned. The fresh state arrives just after that, so a move the computer made meanwhile removed the note at once. Now the moves are counted when you leave and read from the first state after the return. The note names the computer's move made meanwhile (not one it makes after you are back) and stays until your next move; a takeback ends it.
- **Ended while away:** the reconnect gets 4404 (the game left memory). The game page already opened it in Past games, without a word. Now it passes `endedWhileAway` in the router state (only when the connection had dropped first; a game simply not live when opened says nothing), and the replay says so.
- **Leaving a bot game** also says that the clock keeps running while you are away.
- **The engine stays in the bundle** (about 1.2 MB of the ~3.5 MB compressed live update, unchanged since #129): analysis works offline, and there is one download path.
- **No new native build, so no minimum-version bump:** everything ships as a live update.
- **Not done here:** the device runs (the maintainer's manual test plan, docs/dev/android.md).

## Step F66 — No more "not a player" page: 4404 for someone else's game (GitHub issue #179)

- **Why:** since Quick-Chess/QuickChess_Backend#188 the server answers a signed-in player who isn't
  in a game exactly as for a game that doesn't exist: `404 GAME_NOT_FOUND` over HTTP, close `4404`
  on the game WebSocket, so an id tells nobody else that a live game exists. `4403` and
  `NOT_A_PLAYER` are never sent any more.
- **Removed:** `CLOSE_CODES.NOT_A_PLAYER`, the `forbidden` connection status, the "You're not a
  player in this game." page and its lobby link (it was the link's only use). Someone else's game
  now takes the 4404 path: its Past games page, which says "Game not found" for a game that isn't
  yours.
- **`onGone(whileAway)`**: the reason it took could only be "not found" any more, so it is gone,
  and the page passes `showNotLive` itself. _Not taken:_ keeping the one-value parameter.
- **No code for older servers:** production runs #188, and a `4403` would now be an unknown code
  (reconnect, then 4404).
- **Tests:** the `4403` cases are removed; the 4404 tests already cover the page someone else's
  game now gets.

## Step F67 — Public games, part 1: Public/Private at creation, join or watch, the spectator view (GitHub issue #181)

Quick-Chess/QuickChess_Backend#201 (epic #203) lets anyone signed in watch a public game live.

- **Visibility at creation only:** a Private / Public choice in the lobby's New game and in the
  bot setup, Private every time (never remembered, so nobody makes a game public by habit). "Play
  again" keeps the finished game's visibility. A badge says which a game is.
- **The game page reads before it joins** (`GET /games/:id`), because the answer now depends on
  your role: a preview of a waiting game, a spectator view, or 403. A waiting **private** game is
  still joined at once (the link was shared to invite you). _Kept for older servers:_ any 404 from
  the read falls back to the join, which decides (an older server answers 404 for anyone else's
  game, and tests that answer only the join keep working).
- **One connection, above both views:** `GameSession` owns `useGameSocket` and shows `LiveGame` or
  `SpectatorGame` by the snapshot's `yourColor`. A spectator who joins keeps the connection: the
  server switches it and the next state has their colour (no reconnect, as backend #201 decided).
  _Not taken:_ a spectator mode threaded through `useLiveGame` (every rule there is about your
  colour) or reconnecting after the join (a gap in updates).
- **A separate read-only view** for spectators: no game actions, no analysis link, nothing sent;
  away players from `disconnectMsLeft` (spectators get no presence messages); White at the bottom
  with Flip board; the result by colour ("Black won. White resigned.").
- **Spectators keep their connection on a hidden page:** the hidden-page close starts the
  server's away rule, which applies to players only.
- **The count:** `spectators` in every state plus the `spectators` message; "N watching" for
  players and spectators, nothing at 0; never names.
- **New final codes:** `4403` (private) and `4430` (too many spectators), with their messages, no
  reconnect.
- **Not here:** "View replay" for spectators (the public replay page is part 2, #182), and a
  player in a game opening another game's link (backend #175: the popup is #163).
- **Tests:** `Spectator.test.tsx` (every row of the page's table, the spectator view, the seat
  switch on one connection, both races, 4403 / 4430, the hidden page, the players' count and
  badge), the lobby's and bot setup's choice, the status texts, the socket's new messages and
  codes. Breaking the hidden-page rule, the seat switch or 4430 each made tests fail.

## Step F68 — Your current game: GET /me/game and GAME_IN_PROGRESS (GitHub issue #183)

Quick-Chess/QuickChess_Backend#175 (PR #206) allows one game per player, waiting or being played,
against anyone, and changed two answers the website reads.

- **`GET /me/games` (a list) → `GET /me/game`** (one game or `null`): `gamesApi.currentGame()`
  with `gameSummarySchema.nullable()`. The lobby's section is **Your current game**, one card,
  the same card as before. The Play vs computer card's **Continue** reads the same query: only
  when your game is against the computer and being played. A game against a person is the
  lobby's card; Choose a level stays, and starting is refused with a way to your game.
- **`409 GAME_IN_PROGRESS`** (create, join, start a bot game) replaces `BOT_GAME_LIMIT`. Its text
  depends on `details.status` (in `toUserMessage`, so the lobby's create and join get it too):
  waiting → "You already have a game waiting for an opponent. Cancel it first."; active →
  "You're already playing a game. Finish it first." The bot setup adds **Go to your game**
  (`gameInProgress(error)`, `entities/game/model/gameInProgress.ts`). _Not taken:_ one sentence
  for both (it can't say what to do: a waiting game is cancelled, a game in play is finished).
- **`TOO_MANY_LIVE_GAMES` on the bot setup** (a full server, now also for bot games): the
  server's message, no countdown (it sends no `Retry-After`); the countdown stays for `BOT_BUSY`.
- **No code for the older backend:** PR #206 is merged, and this repository's End-to-end check
  runs the backend's `main`.
- **Not here:** the popups for create and join, and opening your game after signing in (#163).
- **Tests:** the lobby (a waiting and a playing game, one card; none or a failed call; create
  refused), the Play vs computer card (Continue for a bot game; none for a game against a person),
  the bot setup (`GAME_IN_PROGRESS` waiting and active with the link; `TOO_MANY_LIVE_GAMES`),
  `gameInProgress`, `toUserMessage`. Every `/me/games` mock is now `/me/game`. Breaking the
  bot-only Continue, the link, or the waiting sentence each made tests fail.

## Step F69 — One game per player: the popup, and your game first in the lobby (GitHub issue #163)

- **One popup** (`entities/game/ui/GameInProgressDialog.tsx`) for `409 GAME_IN_PROGRESS`
  (`details: { gameId, status }`, backend #175): waiting → "You already have a game waiting for
  an opponent", **Switch to it**; active → "You have a game in progress", **Go back to it**; both
  with **Not now**. It only leads to `/game/<gameId>`: no "resign it and continue" (dropped from
  the issue on 26 Dec): a game is ended on its own page.
- **Where:** the lobby's Create and Join forms (instead of the error line), and the game page:
  `GET /games/:id` → 409 (backend #207: no watching while you have a game) or the join → 409
  show `PlayingElsewhere`, a notice with **Go to your game** and **Go to the lobby** that stays
  after **Not now**. The bot setup keeps its inline refusal with **Go to your game** (Step F68):
  it has the settings to keep on screen.
- **4431** ("You are playing another game", backend #207) is a **final** close code
  (`playing-elsewhere`): a spectator page whose player started or joined a game elsewhere stops
  reconnecting (before this it retried with backoff, refused each time) and shows
  `PlayingElsewhere`; the socket carries no game id, so it reads `GET /me/game` for the link and
  the popup (none if that game is already over: only the lobby link).
- **After sign-in: the lobby, never your game** (changed on 27 Dec, at the user's request; the
  first version of this PR opened the game). A shared game link still wins; otherwise the lobby,
  where **Your current game** is now the first section, highlighted, its link ending
  **Continue →** (in progress) or **Open →** (waiting). A player who signs in on a second device
  is one tap from the game, and chooses to go back. Login itself makes no `GET /me/game` call:
  the lobby asks afresh (`refetchOnMount: 'always'`), as before.
- **Tests:** `GameInProgress.test.tsx` (the lobby's two forms, a shared link: 409 from the read
  and from the join, **Not now**, 4431: the popup and no reconnect, and with no game left),
  `LoginPage.test.tsx` (with a game in progress, login lands in the lobby with **Continue**),
  `LobbyPage.test.tsx` (the card above Create game, **Continue** or **Open**),
  `GameSocketClient.test.ts` (4431 final); the lobby and session tests follow the new behaviour.
  Making 4431 retry, moving the card back below the forms, or dropping the popup on a link or a join
  each fails them.

## Step F70 — Public games, part 2: public replays, player profiles, visibility badges (GitHub issue #182)

Backend Quick-Chess/QuickChess_Backend#202 (routes) and #210 (`visibility` on Past games).

- **Pages** (`features/public-games`): `/games/:gameId/replay` and `/players/:username`, signed
  in only. Both links are returned to after login, like a game link (`useReturnTo`).
- **Replay:** read-only, **no analysis or PGN**; one of the game's players (`youPlayed`) is sent
  to their own Past games page instead. A 404 is asked once more after 1 s (a game that ended a
  moment ago may not be saved yet), then "This game isn't available." (unknown and private read
  the same). Stepping: the buttons and keys of `MoveReplay`/`useReplay`, plus a horizontal swipe
  of 40 px on the board (a mostly vertical one scrolls the page). White at the bottom, unless the
  computer played White: then the person is.
- **Profile stats:** the backend's two records (`{ human, bot }`, #58 keeps them apart), each with
  a win rate (wins over games counted; "—" with none), instead of one combined line.
- **Public games list:** `useInfiniteQuery` on `nextCursor`, 20 a page, **Load more** (no
  infinite scroll: a button is predictable and keyboard-friendly); skeleton rows while loading.
- **Username links** (`entities/player` `PlayerLink`): live player bars (players and
  spectators), Past games' replay (header and bars), the public replay. Live games and Past games
  send the username as `name`; the public routes send `profile` (null → plain text: the
  computer, a banned or removed account). **Not** in list rows that are links themselves (Past
  games, a profile's games, the lobby card): a link inside a link is invalid HTML and confusing to
  screen readers. A link in a live game goes through the leave-the-game question.
- **Badges:** `SavedVisibility` on the result screen and on Past games' replay ("Public · on both
  players' profiles" / "Private · only you two can see it"; against the computer "on your
  profile" / "only you"), the short `VisibilityBadge` in the Past games list. From an older
  server without `visibility` (before #210): no badge rather than a guess. **Copy replay link**
  for public games reuses `CopyLinkButton` (now with `url` and labels).
- **Android:** the app is the website in a WebView, so the new routes work there as a live
  update. Opening `chess.quadtekk.in` links from outside the app is not set up (no App Links yet,
  as for game links): not changed here.
- `useDocumentTitle` moved from features/docs to shared/lib, for the new pages' tab titles.
- **Tests:** `PublicGames.test.tsx` (14), and in `GamePage.test.tsx` and `PastGames.test.tsx` the
  badges, the replay link and the name links. Removing the `youPlayed` redirect, the 404 retry or
  the plain text for a missing profile each makes tests fail.

## Step F71 — One connection per game: a game opened elsewhere (4410), and both players' presence (GitHub issue #193)

The backend keeps one connection per user per game (Quick-Chess/QuickChess_Backend#220): opening
the same game on another device or tab takes it over and closes the older connection with `4410`.
An open connection is no longer closed because its session ended; the session is checked only when
connecting.

| Decision                                                                              | Why                                                                                     |
| ------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------- |
| `4410` is a final status, `opened-elsewhere`                                          | Any unknown code used to reconnect: two tabs would keep taking the game from each other |
| **Play here** / **Watch here** connects again (a new `GameConnection` key)            | Taking the game back is the person's choice, never automatic                            |
| The new connection starts without the page's first state                              | The server sends the current one at once; the old one could be stale                    |
| Spectators read each player's dot from `presence`, falling back to `disconnectMsLeft` | Live from the server, as players see it; an older server still works                    |

- **Tests:** `GameSocketClient.test.ts` (4410 final, `presence` → `players`, reset on a drop),
  `GamePage.test.tsx` (the screen; **Play here** reconnects), `Spectator.test.tsx` (the dots from
  `presence`; **Watch here**).

## Step F72 — The game-over panel says whether the game was saved (GitHub issue #195)

The backend saves a finished game before it leaves memory and tells the players,
`{ type: 'game_saved', saved }` (Quick-Chess/QuickChess_Backend#221).

| Answer                    | The panel                                                                                                                                                        |
| ------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `saved: true`             | "Saved in your past games." Otherwise as before                                                                                                                  |
| `saved: false`            | "This game could not be saved, so it isn't in your past games." No visibility badge and no replay link (there is no past game); **View board** becomes **Close** |
| Nothing (an older server) | As before                                                                                                                                                        |

- **Tests:** `GameSocketClient.test.ts` (`game_saved` → `saved`), `GamePage.test.tsx` (saved, not
  saved with **Close**, an older server).

## Step F73 — Join and watch over the WebSocket (GitHub issue #192)

The backend no longer has `POST /games/:id/join` (Quick-Chess/QuickChess_Backend#222). Someone
who opens a game they aren't playing connects as a visitor: the server sends
`seat_available { canWatch }` (a waiting game) or `seat_taken` (a public game being played) and
nothing of the game until the answer, `join` or `watch`.

| Where                         | What happens                                                                                                 |
| ----------------------------- | ------------------------------------------------------------------------------------------------------------ |
| A waiting public game's link  | "Join or watch" (as before), now with **Back to lobby**; the choice is sent once the server offers it        |
| A waiting private game's link | "Join this game?": asked first, no longer joined at once                                                     |
| A public game being played    | "Watch this game?", naming both players; nothing connects until **Watch**                                    |
| The lobby's **Join game**     | Opens the game page, which asks (decided with the maintainer: always ask). Errors show there                 |
| Lost seat, public game        | `seat_taken` → "Someone just took the seat. You can still watch." with **Watch**                             |
| Lost seat, private game       | `error GAME_FULL`, then `4403` → "Someone just took the seat. This game is private, so it can’t be watched." |
| A spectator's **Join**        | `join` on the connection; `GAME_FULL` → "Someone just took the seat", still watching                         |

- **The choice is remembered for the connection** (`intent` in `GameSession`): sent once per offer
  that allows it, so **Play here** / **Watch here** after a takeover (4410) answers the new offer by
  itself.
- **The 404 fallback is gone:** an older server answered 404 for anyone else's game, and the page
  joined to find out. Now `GAME_NOT_FOUND` opens Past games.
- `joinedGame.ts` stays for a new bot game only.
- **Tests:** `GameSocketClient.test.ts` (the offers, `join` / `watch`), `Spectator.test.tsx` (the
  three cards, both races, a spectator's join, takeover), `LobbyPage.test.tsx`,
  `GameInProgress.test.tsx`, `LoginPage.test.tsx`; the other tests answer `GET /games/:id`
  instead of the join.

## Step F74 — A move on its way, and nothing before 'authenticated' (GitHub issues #1, #141)

**#1, a move could stay pending and lock the board.** A move is shown at once and was cleared only
by a state with more moves, or by an error with a later `performance.now()`. A move lost in a
reconnect (the new state has the same moves, no error) stayed shown, the board locked and the clock
ran out; and in browsers with a coarse clock (Firefox fingerprinting protection, Tor: up to 100 ms
steps) a refusal at the same time was ignored.

- **Event numbers, not clock time:** `useGameSocket` gives each state, error, hint and
  `authenticated` the next number (`seq`). A pending move, a one-shot button click (Offer draw,
  Take back) and a hint request remember `currentSeq()`; an answer counts when its number is
  higher.
- **The pending move is dropped** by an error after it, by a reconnect (`openSeq` after it: the
  server's new state has the move or not), or after `MOVE_ANSWER_TIMEOUT_MS` (5 s) without an
  answer: the piece goes back, "Move not delivered. Try again.", the board unlocks. The notice goes
  with your next move or once the game moves on (a late answer still shows).
- **A state about something else** (presence, a spectator) **doesn't drop it** (decided with the
  maintainer): otherwise the piece jumps back for a moment and a second move could be sent.
- The board stays locked from the move until one of those (as before).

**#141, actions before `authenticated`.** The server checks the session after the socket opens.

- **No board until the first `authenticated`** (decided with the maintainer): `GameSession` shows
  "Connecting to the game…" (or "Joining…"), for players and spectators. `authenticated` is
  always the server's first message: a connection it refuses is only closed.
- **After a drop the board stays, locked** (`connected` in `useLiveGame`): the board, Resign,
  Offer draw, Accept / Decline, Take back, Hint and a spectator's Join, with the away countdown.
- `GameSocketClient.send` sends only once `authenticated` (else `not-connected`). The backend now
  ignores what arrives before it (Quick-Chess/QuickChess_Backend#240: the held messages removed).

**Tests:** `GamePage.test.tsx` "a move on its way (#1)": shown at once and locked; a state about
something else keeps it; lost in a reconnect → back, playable; got before the drop → kept; a refusal
at the same clock time; the 5 s timeout and a late answer; Offer draw at the same clock time.
"until the server accepts the connection (#141)": no board and nothing sent; the board once
accepted; locked after a drop (no move dots); a draw offer can't be answered while reconnecting.
`GameSocketClient.test.ts`: nothing sent before `authenticated`, on the first and a new
connection. Tests that open a game page now accept its connection first (`findGamePage` in
`test/helpers.tsx`). Fault-checked: each of the reconnect drop, the event-number error check, the
timeout, the send check, the loader and the board lock makes a test fail when removed.

## Step F75 — Play, the searching screen, and Cancel on a waiting game (GitHub issue #202)

**Why:** the lobby redesign (decided with the maintainer, 28 Dec 2026; backend
Quick-Chess/QuickChess_Backend#242): a **Play** button that pairs two people who want a game now,
and a visible Cancel while you wait.

**Decided:**

- **Play** (`features/play`): `POST /games/play`, then the game page with the answer. Matched → the
  board at once, never a Cancel button. Otherwise the game page shows the **searching screen**
  instead of the board: "Searching for an opponent…", the countdown (`searchMsLeft`, counted from
  when the search was created), and **Cancel search**.
- **Cancel shows only while connected and waiting** (after `authenticated`), for a Play search and
  for your private game waiting for its friend (**Cancel game**). It is `DELETE /games/:id` (no new
  socket message); the server closes the connection (4000); the page goes to the lobby, which says
  "Search cancelled." / "Game cancelled." once. The leave guard lets go first (the navigation runs in
  an effect after the guard re-rendered).
- **The search ends without a game:** `4001` → "No opponent found in 5 minutes. Try again."; a
  search that is gone on reconnect (`4404`: the server ends a search as soon as its page drops) →
  "The search ended: the connection was lost." Both offer **Try again** (Play again) and **Back to
  the lobby**; never the "Game not found" of Past games.
- **Leaving** a search asks "Stop searching?" (Keep searching / Stop and leave).
- The lobby's current game says "Searching for an opponent" for a search.

**Tests:** `src/features/play/Play.test.tsx` (19): one request per double click; 503; the lobby's "Searching for an opponent"; a search closed elsewhere (4000); the countdown going down; the card's notice; matched at once (no
searching, no Cancel); 409 popup; 429 message; the searching screen (no board, the countdown,
Cancel only once connected, hidden after a drop); matched → the board; Cancel search → DELETE, the
lobby's notice, no leave question; 4001 → Try again plays again; 4404 → the lost text; leaving asks;
Cancel game on a private game (shown once connected, hidden after a drop, DELETE → the lobby's
notice; GAME_NOT_WAITING → the game goes on). Fault-checked: showing Cancel while not connected
(search or private game), treating a lost search as "not live", ignoring 4001, or keeping the guard
after a cancel each fails a test.

## Step F76 — The Spectate list; spectators never take the seat (GitHub issue #203)

**Why:** the lobby redesign (decided with the maintainer, 28 Dec 2026; backend
Quick-Chess/QuickChess_Backend#243): a **Spectate** button listing every game that can be watched,
and watching as its own path.

**Decided:**

- `/spectate` (`features/spectate`): tiles from `GET /games/spectate`: the players (or "Waiting for
  an opponent"), "vs computer" with the bot's name and level, the time control, the moves and how
  many watch. **Spectate** opens the game with `watchGameState`: the game page watches at once
  (no "Watch this game?" question); a link opened directly still asks.
- **Hide waiting games:** a switch, on by default, remembered on the device
  (`quickchess.spectate.hideWaiting`); off asks the list with `waiting=true`.
- **Refresh:** every 10 s while visible (paused in a hidden tab) and when the tab is shown again;
  the previous list stays while the next loads.
- **A game ended meanwhile:** the game page's usual `404` → Past games' "Game not found".
- **No Join as player in the spectator view:** the backend refuses a spectator's `join`. A waiting
  game says "You’ll see the game as soon as it starts."

**Tests:** `src/features/spectate/Spectate.test.tsx` (14): the lobby card; tiles; "vs computer";
empty; error; the switch (default on, `waiting=false`; off shows waiting tiles and is remembered;
remembered off); the 10 s refresh; refresh on tab focus; Spectate on a played and a waiting game
watches at once (only `watch` sent); ended meanwhile; a direct link still asks. `Spectator.test.tsx`:
no Join button, the waiting text, the game appearing when someone joins. Fault-checked: the
default, remembering, the interval, the focus refresh and both watch paths each fail a test.

## Step F77 — Spectators On/Off, the lobby's options, and "Join this game?" for links (GitHub issue #204)

**Why:** the lobby redesign's third feature (decided with the maintainer, 28 Dec 2026; backend
Quick-Chess/QuickChess_Backend#247).

**Decided:**

- **Spectators On/Off** replaces Public/Private everywhere: the creation switch (`VisibilityChoice`,
  now a `Switch`), the badges, the result panel, Past games and the replay. The API keeps
  `visibility` (`public` = On).
- **On by default** in the Private game form and the bot setup; never remembered.
- **Lobby order:** your current game, then Play, Private game (was "New game"), Spectate, Play vs
  computer, and **Have a code?** (was "Join a game") last.
- **A waiting game opened by link or code:** "Join this game?" with **Join as player** only.
  Watching a waiting game is the Spectate list's path (`watchGameState`); the server offers both
  (`canWatch: true`), so the rule lives here: JoinOrWatch has no Watch, and SeatOffer shows a free
  seat alone.
- **A game being played opened by link:** On → "Watch this game?" as before; Off → "This game is
  private."
- The waiting player's hint: "The link invites a player. Anyone can watch from Spectate."
- `shared/ui/Switch`: one switch for Spectators and Hide waiting games.

**Tests:** LobbyPage (the options in order; Spectators On at first, its text, Off sends private;
created without choosing → public), BotSetup (On at first; Off sends private; not remembered),
SeatOffer and Spectator (a link to a waiting game: Join only; from the list: watch at once),
ui.test (Switch: click, keyboard, disabled), and the new wording in GamePage, PastGames and
PublicGames. Fault-checked: Watch back on the join card or SeatOffer, the bot default Off and
the old lobby order each fail a test.

## Step F78 — A link to a game being played watches it at once (GitHub issue #208)

**Why:** the maintainer's choice (29 Dec 2026): opening a link to a game with Spectators On should
work like Spectate's button, with no extra question.

**Decided:**

- A game being played with Spectators On (`role: spectator` from `GET /games/:id`) opens
  `GameSession` with intent `watch` at once: the "Watch this game?" card (GamePage's
  `offer-watch` state) is gone.
- **Unchanged:** a waiting game's link asks "Join this game?" (F77); Spectators Off says "This game
  is private."; someone else taking the seat while you join still offers watching (SeatOffer).
- One-game rule unchanged: someone with a game of their own still gets the popup (409) first, and
  4431 if their own game starts while they watch.

**Tests:** Spectator.test (a link connects and sends `watch`, no card, no Join), Spectate.test (the
direct link watches too), GameInProgress.test (watching from a link). Fault-checked: keeping the
card for links fails 11 tests.

## Step F79 — A waiting game closed while watching: the board goes at once (GitHub issue #210)

**Why:** a bug the maintainer found: a friend watching a waiting game kept seeing the board after
the player cancelled it, until a reload. The server did close every connection (4000 "Game
ended"); the spectator view only changed one line and kept "Waiting for an opponent…".

**Decided:**

- A waiting game whose connection ends (`ended`: cancelled, or its creator left) replaces the
  spectator view with "This game was closed" ("It was cancelled, or its player left, before anyone
  joined.") and **Back to Spectate** / **Back to lobby**. No reconnect.
- A game being played that ends keeps the board and the result, as before (the players' moves and
  the result reach spectators live).

**Tests:** Spectator.test: cancelled while watching → the card at once, no board or waiting text,
both links, one connection; a played game that ends keeps the board. Fault-checked.

## Step F80 — The admin area in the app: Overview, Logs and Users (GitHub issue #153)

**Why:** the backend's static admin page was removed with its admin API (Quick-Chess/QuickChess_Backend#133),
so the admin numbers, the logs and banning had no screen. The bot monitoring screens (#175) are
built on this area.

**Decided:**

- **No separate login.** Admins sign in like players; `GET /admin/session` decides: 200 → the
  area; `403 NOT_AN_ADMIN` → "This account isn't an admin" (still signed in); 401 → the login
  screen, then back to the same admin page (`useReturnTo` accepts `/admin` pages with their
  query). An admin call refused with 403 later asks the session again, so the page follows a role
  taken away.
- **The header's Admin link** comes from the same `GET /admin/session`, asked once per sign-in
  and kept (a player's 403 isn't retried). `GET /me` has no role, and the issue asked for this
  call rather than a backend change. Not shown in the Android app: the admin area is for the
  website.
- **Lazy, like Insights:** `/admin/*` loads on demand, so the charts stay out of the main bundle.
- **Charts shared, not copied:** `ChartCard`, `TimeSeriesChart`, `StatCard`, `BarList`,
  `Sparkline`, `Section`, the palette and the number formats moved from `features/insights` to
  `shared/charts` (a feature may not reach into another's files). `viewerUtcOffset`, `useNow` and
  `usePageVisible` moved to `shared/lib`. Insights re-exports them; it works as before.
  `StatCard` gained `upIsBad` (errors and response time rising show red).
- **Filters in the address** on Logs (`?range&level&service&q`) and Users (`?q&page`): a view can
  be reloaded, bookmarked and sent; each change is a history step. Values the backend wouldn't
  accept are dropped. Searches are sent on Enter or Search, not on every key.
- **Overview** refreshes every 10 s while the tab is visible, with a switch to turn it off.
  **Logs** doesn't refresh on its own (an admin reading entries shouldn't have them move).
- **Users:** no actions on admins (yourself included): the backend refuses them (`TARGET_IS_ADMIN`).
  Ban needs a reason (the player sees it) and a length, 7 days by default; End sessions asks
  first (an `AlertDialog`); Unban doesn't (it can't hurt).
- **A problem's `lastTime`** comes as Postgres text ("2026-12-31 10:00:00.123+00": a computed
  column isn't turned into a Date by the backend's database driver), so the schema turns it into
  ISO.
- **Docs:** the Admin guide (`docs/admin-guide.md`, in /docs under Product & engineering).

**Tests:** AdminArea.test (admin, player, signed out, 401, the role taken away, server down, an
unknown page; the Overview's numbers, the 10 s refresh and its switch, an error), Logs.test (the
filters read and written, what is asked, the totals and their colours, the chart tables, the
tables and their links, empty, an error; the entries, their details, Show this …, Load older),
Users.test (the list, search and pages, ban with each length and each refusal, unban, end
sessions with Cancel), admin.test (the time format), session.test (returning to /admin).
The end-to-end admin flow and the axe scans of these screens: Quick-Chess/QuickChess_E2E.

## Step F81 — Bot monitoring in the admin area (GitHub issue #175)

**Why:** the backend counts the bot engine and the bot games (Quick-Chess/QuickChess_Backend#95,
#234, #235), and nobody could see them. Admin only: not on Insights (decided 25 Dec 2026).

**Decided:**

- **On the Overview, not a screen of its own:** the engine and the last 24 hours come with
  `GET /admin/live`, so they refresh with the rest every 10 s. The engine's state is a
  `StatusPill` (icon and word): Ready, Degraded, Unavailable, or Off when bot games are turned
  off. `StatusPill` moved from `features/insights` to `shared/charts` for this.
- **Bot games** (`/admin/bots`) is a tab: the saved games over 7 or 30 days, the range in the
  address (`?range=30d`; anything else reads as 7 days). No auto-refresh, like Logs.
- **Names from the bot catalogue** (`GET /bots`, the query the bot setup uses): the backend
  counts by character id and level only. Without the catalogue, or for an id it no longer lists,
  the id is shown; no character → "No character", no level → "Custom Elo".
- **Every day of the range on the chart:** the backend leaves out days without games; the page
  fills them with 0, counting days on the same fixed offset it sent (`utcOffset`), so they match
  the backend's.
- **Rates as percentages, averages to one decimal;** "—" when the backend sends null (no games).

## Step F82 — The verify email page (GitHub issue #215, backend #18)

**Why:** since backend #18 a new account has no session until the 6-digit code sent to its email is
entered.

**Decided:**

- One page, `/verify-email`, for both ways in: after sign-up, and after a login refused with
  `EMAIL_NOT_VERIFIED` (the answer names the email, since the player may have typed a username).
- The email and the page to return to travel in the router state, like `ReturnTo`: a reload keeps
  them, and the email isn't in the address. Opened without them, the page leads to login.
- The page sends no code when it opens: the backend already has. Only **Resend code** does.
- The right code logs the player in and goes on to the lobby, or to the game they were invited to.
- The field keeps digits only, so a pasted "123 456" works.
- better-auth's `429` has no code of its own, so the page goes by the status: "Wait a minute".

**Tests:** VerifyEmailPage.test (each refusal, Resend, nothing sent on load), LoginPage.test (from
sign-up, from login, from a game link), authApi.test.
