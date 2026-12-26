# Technical reference

Technical reference for every request, message, code and timer. The narrative version is the
[How a game works](user-event-journey.md). The backend's `README.md` remains the source for
request and response bodies.

> [!NOTE]
> For developers. Players don't need this page: see the [User guide](user-guide.md).

## HTTP endpoints

All requests send the session cookies automatically. `POST` and `DELETE` must come from an
allowed origin (`403 FORBIDDEN_ORIGIN` otherwise). In development the frontend calls them under
`/api/…` through the Next.js dev server.

| Method + path                                         | Login needed | Used by the frontend when…                                                             | Success                                                 |
| ----------------------------------------------------- | ------------ | -------------------------------------------------------------------------------------- | ------------------------------------------------------- |
| `GET /me`                                             | yes          | the app opens (who is logged in?)                                                      | `200 { user }`                                          |
| `POST /api/auth/sign-up/email`                        | no (sets it) | Sign up `{ username, email, password, name }` (better-auth)                            | `200 { user }` + cookies                                |
| `POST /api/auth/sign-in/email` or `/sign-in/username` | no (sets it) | Log in (an email address → email, else username)                                       | `200 { user }` + cookies                                |
| `POST /api/auth/sign-out`                             | yes          | Log out (keepalive)                                                                    | `200`, cookies removed                                  |
| `POST /games`                                         | yes          | Create game                                                                            | `201 { ...game, yourColor }`                            |
| `POST /games/:id/join`                                | yes          | Join game, and every opening of a game page                                            | `200 { ...game, yourColor }`                            |
| `DELETE /games/:id`                                   | creator      | Cancel game and leave (waiting only)                                                   | `204`                                                   |
| `GET /games/:id`                                      | no           | (not used by the frontend)                                                             | `200 game`                                              |
| `GET /me/game`                                        | yes          | Lobby: Your current game; Play vs computer's Continue                                  | `200 summary` or `200 null` (one at most, backend #175) |
| `GET /me/stats`                                       | yes          | Past games: your record (`?opponent=human\|bot`, two cards)                            | `200 { played, wins, losses, draws }`                   |
| `GET /me/past-games`                                  | yes          | Past games list (`?result=all\|win\|loss\|draw&opponent=all\|human\|bot&page=`)        | `200 { games, page, pageSize, total, totalPages }`      |
| `GET /bots`                                           | no           | Lobby card and setup: levels, Advanced ranges, on or off                               | `200 { enabled, engine, levels, custom, timeControls }` |
| `POST /games/bot`                                     | yes          | Start game, Play again (`{ level, color }` or `{ elo, thinkMs?, color }`, always 10+0) | `201 { ...game, yourColor }` (already active)           |
| `GET /me/past-games/:id`                              | yes          | Replay; also after a game link gives 404                                               | `200 saved game`                                        |
| `GET /health`, `/health/ready`                        | no           | (platform health checks)                                                               | `200` / `503` if DB unreachable                         |

## WebSocket messages

Endpoint: `/ws/games/<gameId>` (same host as the API; `wss://` in production). One connection =
your seat in one game (backend #86). Every message is one JSON object. Nothing needs to be sent
to start; send nothing before `authenticated`. Any other URL (e.g. the old `/ws`) is refused with
HTTP `404`.

### Browser → server

Every action is on the connection's game, so none carries a game id.

| Message                                  | Allowed when                                  | Effect                                                                               |
| ---------------------------------------- | --------------------------------------------- | ------------------------------------------------------------------------------------ |
| `{ type: 'move', from, to, promotion? }` | active, your turn                             | play a move                                                                          |
| `{ type: 'resign' }`                     | active                                        | you lose (`resignation`)                                                             |
| `{ type: 'offer_draw' }`                 | active, after move 1, no open offer of yours  | offer (or accept the opponent's)                                                     |
| `{ type: 'accept_draw' }`                | opponent offered                              | draw (`draw_agreed`)                                                                 |
| `{ type: 'decline_draw' }`               | opponent offered                              | offer removed                                                                        |
| `{ type: 'takeback' }`                   | bot game, active, a move of yours to undo     | your last move (and the computer's reply) undone                                     |
| `{ type: 'request_hint' }`               | bot game, your move, hints left, none waiting | `game_state` (`hintsUsed` + 1, `hintsLeft` − 1, `assisted`), then `hint` to this tab |

### Server → browser

| Message                                             | When                                                                                                                                                                                  |
| --------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `{ type: 'authenticated', player }`                 | right after connecting, once the session and your seat in the game were checked                                                                                                       |
| `{ type: 'game_state', game, role, yourColor }`     | right after `authenticated`, and every time the game changes (join, move, offer, presence, end). `role` `spectator` and `yourColor: null` while watching a public game (backend #201) |
| `{ type: 'spectators', count }`                     | how many watch the game (backend #201), when it changes; at most every 2 s                                                                                                            |
| `{ type: 'hint', from, to, promotion?, hintsLeft }` | your hint (bot games), to the tab that asked, after the `game_state` that counts it; shown while the position is the same                                                             |
| `{ type: 'opponent_presence', connected }`          | players only: right after connecting, and when the opponent's first tab opens / last tab closes                                                                                       |
| `{ type: 'error', code, message }`                  | your message was refused (only you receive it; the connection stays open)                                                                                                             |

### Close codes

| Code   | Meaning                                                                                       | Frontend reaction                                                                                                                                           |
| ------ | --------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `4000` | the game left server memory (it ended: right after the final `game_state`; or it was removed) | no reconnect; keep the result (**View board** → `/past-games/<id>`, **Back to lobby**), or "This game was closed"                                           |
| `4401` | no session, or token invalid                                                                  | log out → Log in screen                                                                                                                                     |
| `4403` | someone else's private game (backend #201)                                                    | no reconnect; "This game is private." with **Go to the lobby**                                                                                              |
| `4404` | no such game (e.g. the server restarted)                                                      | no reconnect; its Past games page: the replay if saved, otherwise "Game not found. Try refreshing the page."                                                |
| `4409` | the session ended (signed out, signed in elsewhere, ended by an admin, suspended)             | Log in screen at once, no reconnect ("Signed in on another device" → says so)                                                                               |
| `4429` | too many messages or connections                                                              | no reconnect; board and game buttons locked; "Too many actions or open tabs. Wait a moment and reload the page." (during a game, plus the 1-minute warning) |
| `4430` | a public game with as many spectators as it takes (backend #201)                              | no reconnect; "This game has as many spectators as it can take. Try again later."                                                                           |
| `1001` | server shutting down                                                                          | reconnect with backoff                                                                                                                                      |
| `1000` | the page closed it (page hidden in a game)                                                    | reconnect when the page is visible again                                                                                                                    |
| other  | network problem                                                                               | reconnect after 1, 2, 4, 8, 10, 10… s                                                                                                                       |

## Error codes and what the player sees

| Code                                                                              | HTTP | Where                          | Shown to the player                                                                                                                                                                    |
| --------------------------------------------------------------------------------- | ---- | ------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `VALIDATION_ERROR`                                                                | 400  | forms, queries                 | the message next to the field                                                                                                                                                          |
| `INVALID_USERNAME_OR_PASSWORD` / `INVALID_EMAIL_OR_PASSWORD`                      | 401  | login                          | "Invalid username or password" / "Invalid email or password"                                                                                                                           |
| `MISSING_TOKEN` / `INVALID_TOKEN`                                                 | 401  | any protected call             | logged out → Log in                                                                                                                                                                    |
| `FORBIDDEN_ORIGIN`                                                                | 403  | POST/DELETE                    | —                                                                                                                                                                                      |
| `USERNAME_IS_ALREADY_TAKEN` (400) / `USER_ALREADY_EXISTS_USE_ANOTHER_EMAIL` (422) | 4xx  | sign up                        | message under the field                                                                                                                                                                |
| `GAME_NOT_FOUND`                                                                  | 404  | join, WS                       | "No live game with this ID." / "This game is no longer live."                                                                                                                          |
| `GAME_FULL`                                                                       | 409  | join                           | "This game already has two players."                                                                                                                                                   |
| `GAME_NOT_WAITING`                                                                | 409  | cancel                         | stays on the page (the opponent just joined)                                                                                                                                           |
| `TOO_MANY_LIVE_GAMES`                                                             | 503  | create                         | "Too many live games are being played. Wait for some time to start a new game."                                                                                                        |
| `GAME_NOT_ACTIVE`                                                                 | —    | WS                             | "The game has not started yet: waiting for an opponent."                                                                                                                               |
| `GAME_OVER`                                                                       | —    | WS                             | "The game is over."                                                                                                                                                                    |
| `NOT_YOUR_TURN`                                                                   | —    | WS                             | "It's your opponent's turn."                                                                                                                                                           |
| `ILLEGAL_MOVE`                                                                    | —    | WS                             | server message, e.g. "e2-e5 is not a legal move"                                                                                                                                       |
| `DRAW_TOO_EARLY`                                                                  | —    | WS                             | button disabled before move 1                                                                                                                                                          |
| `DRAW_ALREADY_OFFERED`                                                            | —    | WS                             | server message (button disabled while waiting)                                                                                                                                         |
| `NO_DRAW_OFFER`                                                                   | —    | WS                             | server message                                                                                                                                                                         |
| `INVALID_MESSAGE`, `NOT_AUTHENTICATED`, `INTERNAL_ERROR`                          | —    | WS                             | server message                                                                                                                                                                         |
| `BOT_UNAVAILABLE`                                                                 | 503  | start a bot game               | "Games against the computer aren't available right now." (the catalogue is refreshed)                                                                                                  |
| `BOT_BUSY`                                                                        | 503  | start a bot game               | "The computer is busy with other games. Try again in N s." (from `Retry-After`; Start waits)                                                                                           |
| `GAME_IN_PROGRESS`                                                                | 409  | create, join, start a bot game | "You're already playing a game. Finish it first." or "You already have a game waiting for an opponent. Cancel it first." (by `details.status`); the bot setup adds **Go to your game** |
| `TAKEBACK_NOT_AVAILABLE`                                                          | —    | WS                             | "There is no move of yours to take back."                                                                                                                                              |
| `TAKEBACK_TOO_SOON`                                                               | —    | WS                             | "One takeback per second. Try again."                                                                                                                                                  |
| `HINT_LIMIT_REACHED`                                                              | —    | WS                             | "You've used all your hints in this game." (next to the button)                                                                                                                        |
| `HINT_NOT_AVAILABLE`                                                              | —    | WS                             | server message, next to the button; with `details.retryable`, **Try again** (the hint isn't used up)                                                                                   |
| `NOT_A_BOT_GAME`                                                                  | —    | WS                             | takeback or hint outside a bot game                                                                                                                                                    |
| `NOT_CONNECTED`                                                                   | —    | frontend only                  | "Not connected to the server. Reconnecting…"                                                                                                                                           |
| `CONNECTION_ENDED`                                                                | —    | frontend only                  | after a final close code: "The connection to this game has ended. Reload the page."                                                                                                    |
| `NETWORK_ERROR`                                                                   | 0    | frontend only                  | "Cannot reach the server. Is it running?"                                                                                                                                              |

## Timers and limits

| Name                    | Value                                                   | Set in                               | Effect when it runs out                    |
| ----------------------- | ------------------------------------------------------- | ------------------------------------ | ------------------------------------------ |
| Time control            | 10 min, +0 s                                            | backend `DEFAULT_TIME_CONTROL`       | `timeout` (or draw if opponent can't mate) |
| First move (White)      | 60 s                                                    | backend `FIRST_MOVE_TIMEOUT_MS`      | `no_first_move`, Black wins                |
| Disconnect              | 60 s                                                    | backend `DISCONNECT_TIMEOUT_MS`      | `disconnected`, that player loses          |
| Away in a bot game      | 5 min                                                   | backend `BOT_ABANDON_TIMEOUT_MS`     | `disconnected`, you lose                   |
| First move, bot game    | 60 s                                                    | backend `FIRST_MOVE_TIMEOUT_MS`      | `aborted` (`no_first_move`), not counted   |
| Bot think time          | per level; custom 0.2 s – `BOT_MAX_MOVETIME_MS` (1.5 s) | backend `engine/strength.ts`, `.env` | capped by the bot's clock                  |
| Draw re-offer to a bot  | 10 plies after a decline                                | backend `DRAW_REPEAT_PLIES`          | declined at once (Offer draw waits)        |
| Takebacks               | 1 per second                                            | backend `TAKEBACK_INTERVAL_MS`       | `TAKEBACK_TOO_SOON`                        |
| Bot games per server    | `MAX_BOT_GAMES` (3)                                     | backend `.env`                       | `503 BOT_BUSY` with `Retry-After`          |
| Games per player        | 1, waiting or being played, any opponent (#175)         | backend `game-eligibility.ts`        | `409 GAME_IN_PROGRESS`                     |
| Creator away (waiting)  | 60 s                                                    | backend `CREATOR_AWAY_TIMEOUT_MS`    | waiting game removed                       |
| Waiting game safety net | 4 h (checked every 4 h)                                 | backend `WAITING_GAME_TTL_MS`        | waiting game removed                       |
| Heartbeat               | ping every 10 s                                         | backend `ws-server.ts`               | silent connection terminated               |
| Max WebSocket message   | 16 KB                                                   | backend `ws-server.ts`               | connection closed                          |
| Max JSON body           | 100 kB                                                  | backend `app.ts`                     | `413 PAYLOAD_TOO_LARGE`                    |
| Live games per server   | `MAX_LIVE_GAMES`                                        | backend `.env`                       | `503 TOO_MANY_LIVE_GAMES` on create        |
| Session (better-auth)   | 7 days, renewed as it is used                           | backend                              | logged out                                 |
| Admin login             | 8 h                                                     | backend `tokens.ts`                  | log in again                               |
| Reconnect backoff       | 1 s doubling to 10 s                                    | frontend `useGameSocket.ts`          | —                                          |
| Clock redraw            | 100 ms                                                  | frontend `clock.ts`                  | —                                          |
| Past games page size    | 20                                                      | backend `PAST_GAMES_PAGE_SIZE`       | —                                          |

## Server log events (admin dashboard)

| Message                                                                           | Level                           | When                                                         |
| --------------------------------------------------------------------------------- | ------------------------------- | ------------------------------------------------------------ |
| `request completed` / `request aborted`                                           | info / warn (4xx) / error (5xx) | every HTTP request (not `/health`, `/admin` when successful) |
| `user signed up`, `user logged in`                                                | info                            | auth                                                         |
| `game created`, `game joined`, `game ended`                                       | info                            | game lifecycle                                               |
| `waiting game removed: creator away`                                              | info                            | creator-away timer                                           |
| `game refused: live game limit reached`                                           | warn                            | create at the limit                                          |
| `game saved` / `could not save finished game`                                     | info / error                    | background save                                              |
| `websocket error`, `unhandled websocket error`                                    | warn / error                    | WebSocket problems                                           |
| `database connected`, `server listening`, `shutdown started`, `shutdown complete` | info                            | lifecycle                                                    |
| `uncaught exception`, `unhandled promise rejection`                               | fatal                           | crash (the process exits)                                    |
