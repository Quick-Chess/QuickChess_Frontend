# How a game works

Every step and event of one game, from opening the app to the final move, with all the branches.

Message names (`POST /games`, `game_state`, …) are explained in the
[Technical reference](events-reference.md). Rules behind the timers are in [Game rules](game-rules.md).

**Actors:** **A** = Alice, who creates the game. **B** = Bob, who joins. **FE** = the browser app.
**API** = the HTTP server. **WS** = the WebSocket server. **GS** = the games service, which holds
live games in server memory and runs their timers. **DB** = Postgres.

> [!TIP]
> **In one minute:** you log in → create a game → share the link → your friend joins → White moves within 60 s → you play with 10-minute clocks → the game ends (checkmate, time, resignation, draw, or a player away for 60 s) → the connection closes and it is saved → **View board** opens it in Past games.

## The whole journey at a glance

```mermaid
flowchart TD
    O[Open app] --> S{GET /me}
    S -- 200 --> L[Lobby]
    S -- 401 --> LI[Log in / Sign up]
    S -- no answer --> U[Cannot reach the server<br/>Try again] --> S
    LI --> L
    LI -- came from a game link --> G
    L -- Create game --> G[Game page: waiting]
    L -- Join by ID / link --> G2[Game page: active]
    G -- opponent joins --> G2
    G -- creator leaves / cancels --> X1[Game removed]
    G2 -- moves --> G2
    G2 -- an ending --> F[Finished: result panel]
    F -- View board --> PG[Past games / replay]
    F -- Back to lobby --> L
```

### Life of a game on the server

```mermaid
stateDiagram-v2
    [*] --> waiting: POST /games
    waiting --> active: join on the WebSocket (second player)
    waiting --> [*]: cancelled / creator away 60 s / 4 h cleanup
    active --> finished: checkmate, resign, timeout, draw, no first move, disconnect
    finished --> [*]: right after its final game_state (connections closed with 4000)
```

Finished games are saved to the database when they end. After the game leaves server memory,
it exists only in Past games.

---

## Stage 1 — Opening the app

| #   | Trigger                 | Event                                                                  | Result                                                                                        |
| --- | ----------------------- | ---------------------------------------------------------------------- | --------------------------------------------------------------------------------------------- |
| 1.1 | Page loads              | FE shows **Loading…** and calls `GET /me` (cookies sent automatically) | —                                                                                             |
| 1.2 | `200 { user }`          | Session = logged in                                                    | Header shows the username, Lobby, Past games, Log out. `/` redirects to `/lobby`              |
| 1.4 | `401` (any other)       | Session = nobody                                                       | Protected pages redirect to **Log in** and remember the address if it was a game link         |
| 1.5 | No answer / proxy error | Session = unreachable                                                  | "Cannot reach the server. Check your connection and try again." + **Try again** (repeats 1.1) |

**Branches:** the address was a game link (`/game/<id>`) and the user is not logged in → after
login, or sign-up and verifying their email, they go **straight to that game** (Stage 4). Otherwise login lands in the
Lobby, also when you have a game: it is never opened for you. The Lobby shows it first, highlighted
(**Your current game**, `GET /me/game`; **Continue →** or **Open →**), so a player who signs in on
a second device gets back to it in one tap, before the away rules run out (#163). Any other
remembered page (Past games, a replay) is ignored.

## Stage 2 — Sign up or log in

```mermaid
sequenceDiagram
    actor A as Alice
    participant FE
    participant API
    participant DB
    A->>FE: fills Log in form
    FE->>API: POST /api/auth/sign-in/username {username, password} (an email → /sign-in/email)
    API->>DB: find user by username or email
    API->>API: bcrypt compare (same time for "no such user")
    API->>DB: delete this user's expired logins, then insert a new login row
    API-->>FE: 200 {user} + Set-Cookie qc_access (15 min), qc_refresh (7 days)
    FE->>FE: session = user, navigate to returnTo (/lobby or the game link)
```

| Trigger                                 | Server checks / events                                                                       | What the user sees                                  |
| --------------------------------------- | -------------------------------------------------------------------------------------------- | --------------------------------------------------- |
| Sign up submitted                       | FE first checks the two passwords match                                                      | "The passwords do not match" (nothing sent)         |
| `POST /api/auth/sign-up/email`          | Validates username (3–30, no spaces, not an email), email, password (8–72 bytes); lowercases | Field messages from the server (`VALIDATION_ERROR`) |
|                                         | Exists → `400 USERNAME_IS_ALREADY_TAKEN` / `422 USER_ALREADY_EXISTS_USE_ANOTHER_EMAIL`       | Message under that field                            |
|                                         | Success: user row, no session yet; a 6-digit code is emailed                                 | **Verify your email**                               |
| `POST /api/auth/email-otp/verify-email` | Right code: email verified, session, cookies (#215)                                          | Lobby (or the invited game)                         |
|                                         | Wrong, expired, or 3 wrong tries → `INVALID_OTP`, `OTP_EXPIRED`, `TOO_MANY_ATTEMPTS`         | A message; **Resend code** sends a new one          |
| `POST /api/auth/sign-in/*`              | Wrong login or password → `401 INVALID_USERNAME_OR_PASSWORD` / `INVALID_EMAIL_OR_PASSWORD`   | The server's message                                |
|                                         | Right password, email not verified → a new code, `403 EMAIL_NOT_VERIFIED`                    | **Verify your email**                               |
|                                         | Success: log `user logged in`                                                                | Lobby (or the invited game)                         |
| Request from a non-allowed site         | `403 FORBIDDEN_ORIGIN` (CSRF protection)                                                     | —                                                   |

## Stage 3 — Lobby: create or join

On entering the lobby FE calls `GET /me/game` to show **Your current game** (your game waiting or in
progress, one at most since backend #175; if this call fails the section is simply hidden).
Creating or joining while you have a game: `409 GAME_IN_PROGRESS` → a popup by its status
(waiting: **Switch to it**; being played: **Go back to it**; **Not now** closes it; #163). It only
leads to your game: ending that game is done on its own page. A shared game link opened while you
have a game gets the same popup (`GET /games/:id` → 409, backend #207), and so does a page
watching a game when the server closes it with `4431` (you started or joined a game elsewhere).

### 3a. Create a game (Alice)

| #    | Trigger                                         | Server events                                                                                                                                        | Result                               |
| ---- | ----------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------ |
| 3a.1 | Alice picks White/Random/Black, **Create game** | `POST /games {color}`                                                                                                                                | —                                    |
| 3a.2 | Server at `MAX_LIVE_GAMES`                      | `503 TOO_MANY_LIVE_GAMES`, log `game refused: live game limit reached` (warn)                                                                        | Error under the form                 |
| 3a.3 | Accepted                                        | GS creates the game: `status = waiting`, random seat if `random`, **creator-away timer = 60 s** starts (until her page connects). Log `game created` | `201` → FE navigates to `/game/<id>` |

### 3b. Join by ID or link (Bob)

| #    | Trigger                  | Events                                                             | Result                                                  |
| ---- | ------------------------ | ------------------------------------------------------------------ | ------------------------------------------------------- |
| 3b.1 | Bob pastes an ID or link | FE extracts the 8-character ID; none found → message, nothing sent | "Enter an 8-character game ID, or paste the game link." |
| 3b.2 | **Join game**            | Nothing sent: the page asks first (Stage 4, backend #222)          | Navigate to `/game/<id>`                                |

**Branches from the lobby:** a session rejected at any call (`401`) → logged out → Log in screen.
Selecting **Your current game** → Stage 4 for that game.

## Stage 4 — Opening the game page (both players, every time)

Every visit to `/game/<id>` (from a shared link, a refresh) first reads the game,
`GET /games/<id>`, whose answer depends on who you are in it (backend #201):

| Answer                                   | The page                                                                |
| ---------------------------------------- | ----------------------------------------------------------------------- |
| you're a player                          | your game (below)                                                       |
| a waiting **public** game you're not in  | "Join or watch": **Join as player**, **Watch** or **Back to lobby**     |
| a waiting **private** game you're not in | "Join this game?": **Join as player** or **Back to lobby**              |
| a **public** game being played           | watched at once: the read-only spectator view (`role: spectator`, #208) |
| `403 GAME_PRIVATE`                       | "This game is private." with **Go to the lobby**                        |
| `404 GAME_NOT_FOUND`                     | its Past games page (below)                                             |

Opening a link seats nobody (backend #222): the choice is made on the WebSocket. The page
connects; the server, seeing someone who isn't a player, sends `seat_available { canWatch }` or
`seat_taken` and nothing of the game; the page answers `join` or `watch` as chosen. If the seat
went first: a public game → `seat_taken`, "Someone just took the seat. You can still watch." and
**Watch**; a private game → `error GAME_FULL`, then `4403`: "Someone just took the seat. This game
is private, so it can’t be watched."

A spectator who takes the empty seat (**Join as player**) sends `join` and keeps the connection:
the next `game_state` has their colour, and the page shows the player's view. If someone was
faster (`GAME_FULL`): "Someone just took the seat", still watching. A hidden page never closes a
spectator's connection: spectators have no away rule. A player's page:

```mermaid
sequenceDiagram
    participant FE
    participant API
    participant WS
    participant GS
    FE->>API: GET /games/<id>
    API-->>FE: 200 {game, role: player, yourColor}
    FE->>FE: show board, open WebSocket
    FE->>WS: connect /ws/games/<id> (cookies + Origin)
    WS->>GS: check session, game and seat, then add the connection to the game's room and sync presence
    WS-->>FE: authenticated {player}
    WS-->>FE: game_state {game, yourColor}
    WS-->>FE: opponent_presence {connected}
```

| Trigger                        | Events                                                                                                                                                | Result                                                                                                                  |
| ------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------- |
| `GET …` → `404 GAME_NOT_FOUND` | FE asks `GET /me/past-games/<id>`                                                                                                                     | Saved game of yours → redirected to its **replay**; otherwise "Game not found. Try refreshing the page."                |
| `GET …` → `401`                | Logged out                                                                                                                                            | Log in screen; after login, back to this game                                                                           |
| WebSocket refused by origin    | HTTP 403 on connect                                                                                                                                   | Reconnecting… (retries)                                                                                                 |
| WS closes `4401`               | Session rejected                                                                                                                                      | Logged out → Log in                                                                                                     |
| WS closes `4409`               | Connecting with a session a sign-in elsewhere ended: no reconnect                                                                                     | The Log in screen ("You signed in on another device" when that is the reason)                                           |
| WS closes `4404`               | Game not live: finished, or e.g. a server restart; or not yours (backend #188) (no reconnect)                                                         | Its **Past games** page (`GET /me/past-games/<id>`, asked once); not there → "Game not found. Try refreshing the page." |
| WS closes `4000`               | The game left server memory, after its last `game_state` (no reconnect)                                                                               | Finished → the result panel stays (**View board**, **Back to lobby**); waiting → "This game was closed."                |
| WS closes `4429`               | Too many messages or connections (no reconnect)                                                                                                       | "Too many actions or open tabs. Wait a moment and reload the page." Board and game buttons locked                       |
| Presence sync on entering      | Waiting game: creator-away timer cancelled. Active game: that player's disconnect timer cancelled; opponent gets `opponent_presence {connected:true}` | Green dot by the opponent's name                                                                                        |

## Stage 5 — Waiting for an opponent (Alice)

Alice sees "Waiting for an opponent. Send them the link.", **Copy link**, and an empty top bar
("waiting for opponent…").

| Trigger                                        | Events                                                                                                                     | Result                                                                           |
| ---------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------- |
| **Copy link**                                  | Clipboard write; if blocked, the link is shown in a box                                                                    | "Link copied"                                                                    |
| Alice switches to another app/tab              | Nothing: the hidden-page rule applies only during an active game                                                           | Game keeps waiting                                                               |
| Alice uses Back / a menu link                  | FE blocks the navigation and asks                                                                                          | **Stay and wait** or **Cancel game and leave**                                   |
| **Cancel game and leave**                      | `DELETE /games/<id>` → game removed, link dead                                                                             | Leaves. (`404` → leaves anyway; `409 GAME_NOT_WAITING` → Bob just joined, stays) |
| Alice closes the tab / reloads / loses network | WS closes → creator-away timer **60 s** starts                                                                             | Back within 60 s → timer cancelled                                               |
| Creator-away timer fires                       | GS removes the game (log `waiting game removed: creator away`). Nobody is told                                             | Link → `404 GAME_NOT_FOUND`                                                      |
| Still waiting after 4 hours                    | 4-hourly cleanup removes it                                                                                                | Same                                                                             |
| **Bob joins** (`join` on the WebSocket)        | GS seats Bob, `status = active`, `startedAt` set, **first-move timer 60 s** starts, log `game joined`, emits a game update | See Stage 6                                                                      |

## Stage 6 — Game starts

When Bob's join is accepted the server emits one game update:

1. **Presence sync**: Bob joined on his open WebSocket, so both are connected (no disconnect
   timer starts).
2. Alice receives `game_state` (`status: active`) → **start sound**, Bob's name appears, status
   line "White to move" / "Your move", first-move notice "Make your first move within 60 s, or
   you lose."
3. Bob's connection became a player's (Stage 4): Alice gets `opponent_presence {connected: true}`.

**Branches:**

| Trigger                            | Events                                                         | Result                                       |
| ---------------------------------- | -------------------------------------------------------------- | -------------------------------------------- |
| White doesn't move within 60 s     | First-move timer fires → game ends `no_first_move`, Black wins | Stage 9                                      |
| Bob never opens the game page      | His disconnect timer fires after 60 s → `disconnected`         | Stage 9, Alice wins                          |
| Draw offered before the first move | `error DRAW_TOO_EARLY` (FE also disables the button)           | "A draw can be offered after the first move" |

## Stage 7 — Playing moves (the main loop)

```mermaid
sequenceDiagram
    actor A as Alice (to move)
    participant FEA as Alice's FE
    participant WS
    participant GS
    participant FEB as Bob's FE
    A->>FEA: drag e2→e4 (or click-click)
    FEA->>FEA: legal per chess.js? promotion? → show the move at once (pending)
    FEA->>WS: move {gameId, from, to, promotion?}
    WS->>GS: makeMove
    GS->>GS: deadlines passed? player? active? your turn? legal?
    GS->>GS: update position, cancel draw offer, switch clocks, record move + clock, cancel first-move timer, check endings, reschedule timer
    GS-->>WS: game updated
    WS-->>FEA: game_state
    WS-->>FEB: game_state
    FEA->>FEA: replace pending with server position, sound
    FEB->>FEB: new position, move/capture/check sound, Bob's clock starts
```

**What the server checks, in order** (the first failure is sent back as `error` to the sender
only):

| Check                                                   | Failure code                      | What the player sees                              |
| ------------------------------------------------------- | --------------------------------- | ------------------------------------------------- |
| A deadline already passed (clock, etc.)                 | game ends first, then `GAME_OVER` | Result panel                                      |
| Game exists, and you play in it (backend #188)          | `GAME_NOT_FOUND`                  | "This game is no longer live."                    |
| Game has started / not finished                         | `GAME_NOT_ACTIVE` / `GAME_OVER`   | "…waiting for an opponent." / "The game is over." |
| It is your turn                                         | `NOT_YOUR_TURN`                   | "It's your opponent's turn."                      |
| The move is legal (and has a promotion piece if needed) | `ILLEGAL_MOVE`                    | e.g. "e2-e5 is not a legal move"                  |

The board stays locked from the move until the server answers. The pending move is dropped, and the board shows the server's position again, on a refusal, on a reconnect (the server's new state has the move or not), or after 5 s without an answer ("Move not delivered. Try again.", GitHub issue #1).

**Effects of an accepted move:**

- **Clocks:** the first move of the game starts Black's clock and costs White nothing. Every later
  move stops the mover's clock and starts the opponent's.
- **Draw offer:** any open offer is cancelled.
- **Endings checked automatically:** checkmate, stalemate, insufficient material, threefold
  repetition, 50-move rule → Stage 9.
- **Timer:** the game's single timer is set to the earliest of: the running clock reaching zero,
  any disconnect deadline.
- **Sounds (both players):** capture → knock; gives check → check chime; otherwise a move click.
  The checked king glows red and the player in check reads "Check! Your king is attacked."
- **Clock display:** the running clock counts down every 100 ms, turns red below 30 s, and shows
  tenths below 10 s.

## Stage 8 — Events that can happen at any time during play

### Draw offer

```mermaid
sequenceDiagram
    participant FEA as Alice's FE
    participant GS
    participant FEB as Bob's FE
    FEA->>GS: offer_draw
    GS-->>FEA: game_state (drawOffer = white): "You offered a draw. Waiting…"
    GS-->>FEB: game_state: "Your opponent offers a draw." [Accept] [Decline]
    alt Bob accepts (or offers back)
        FEB->>GS: accept_draw
        GS-->>FEA: finished, draw_agreed
        GS-->>FEB: finished, draw_agreed
    else Bob declines
        FEB->>GS: decline_draw
        GS-->>FEA: game_state (drawOffer = null)
    else Either player moves
        GS-->>FEA: game_state (drawOffer = null)
    end
```

Errors: `DRAW_ALREADY_OFFERED` (you already have an open offer), `NO_DRAW_OFFER` (nothing to
answer). While Bob is answering an offer, his Resign button is hidden.

### Resign

**Resign** → confirm **Yes, resign** → `resign` → the game ends `resignation`, the opponent wins
→ Stage 9. **No** closes the question; nothing is sent.

### Leaving, hiding the page, losing the connection

| Trigger (during an active game)         | Browser events                                        | Server events                                                                                                                   | Both players see                                                                                                                            |
| --------------------------------------- | ----------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------- |
| Page hidden (other tab, app minimised)  | FE closes its WebSocket on purpose (code 1000)        | Last connection gone → **disconnect timer 60 s**; opponent gets `opponent_presence false` and a `game_state` with the countdown | Away player: "Connection lost… If you're not back within 1 minute, you lose." Opponent: "Black disconnected. Waiting… (59 s)" + alert sound |
| Page visible again                      | FE reconnects at once (Stage 4)                       | Timer cancelled, `opponent_presence true`, new `game_state`                                                                     | Notices disappear                                                                                                                           |
| Tab closed / reload                     | Socket closes                                         | Same as hidden; a reload reconnects within a second or two                                                                      | Same                                                                                                                                        |
| Network lost (no goodbye)               | FE retries after 1, 2, 4, 8, 10, 10… s                | Heartbeat ping every 10 s; no answer to the previous ping → connection terminated (noticed in 10–20 s) → timer starts           | Same                                                                                                                                        |
| Server restarts (deploy)                | Socket closes with 1001; FE retries                   | **All live games are lost** (in memory)                                                                                         | After reconnect: "No live game with this ID"                                                                                                |
| The same game in a second tab or device | The new connection takes the game over (backend #220) | The old connection closes with `4410`; the player never counts as away: no timer, no presence change                            | The old tab: "This game is open on another device or tab", **Play here** takes it back                                                      |
| Disconnect timer fires                  | —                                                     | Game ends `disconnected`, the away player loses                                                                                 | Stage 9                                                                                                                                     |

The away player's **clock keeps running**; if it reaches zero first, the result is `timeout`.

### Leaving with in-app navigation

Back, Lobby, Past games, Log out or the logo during an active game navigate away **without a
warning** and close the connection, which starts the 60 s disconnect timer
([Frontend #2](https://github.com/Quick-Chess/QuickChess_Frontend/issues/2)).

### Session expiry during play

An **open** WebSocket is never closed because its session ended: not when it runs out, a sign-out,
a sign-in on another device or a ban ([Backend #220](https://github.com/Quick-Chess/QuickChess_Backend/issues/220)).
The player finishes the game. When the socket reconnects with a session that has ended, the server
closes it with `4401` (or `4409` after a sign-in elsewhere); FE goes to the Log in screen (a game in
progress goes on: signing in again within 60 s, on any device, keeps it). After a sign-in on another
device, the old device keeps playing until the new device opens the game, which takes it over (`4410`).

## Stage 9 — The game ends

Any of these finishes the game (full table in [Game rules](game-rules.md#how-a-game-ends)):

| Trigger                                                             | Source                       | `result`                                               |
| ------------------------------------------------------------------- | ---------------------------- | ------------------------------------------------------ |
| Move gives checkmate                                                | `move`                       | mover wins, `checkmate`                                |
| Move gives stalemate / insufficient material / threefold / 50 moves | `move`                       | draw with that reason                                  |
| Resign confirmed                                                    | `resign`                     | opponent wins, `resignation`                           |
| Draw accepted, or offered back                                      | `accept_draw` / `offer_draw` | draw, `draw_agreed`                                    |
| Running clock reaches zero                                          | game timer                   | opponent wins, `timeout` (draw if opponent can't mate) |
| White's opening move not made in 60 s                               | game timer                   | Black wins, `no_first_move`                            |
| A player away for 60 s                                              | game timer                   | opponent wins, `disconnected`                          |

Deadlines are also checked whenever any action or lobby list arrives, so a result is never late
even if the timer is a few milliseconds behind. If several deadlines passed, the earliest wins.

**Server events when a game finishes:**

1. `status = finished`, `result` and `endedAt` set, clocks stopped, offers and deadlines cleared,
   timer cancelled, log `game ended`.
2. **Saved to the database in the background**: the game row and every move (with the clock after
   it). Log `game saved` (or `could not save finished game` on error; not retried —
   [Backend #7](https://github.com/Quick-Chess/QuickChess_Backend/issues/7)).
3. `game_state` sent to both players, then the game leaves server memory and its connections
   close with `4000` (backend #177). There is no rematch.

**What players see:** a result panel over the board (**You won / You lost / Draw** + reason),
the win/lose/draw sound, and **confetti for the winner** (only if the game ended while the page was
open). Buttons: **View board** and **Back to lobby**.

## Stage 10 — After the game

The game is over: its connection has closed and the server no longer holds it (backend #177).
Every finished game is read from the database.

| Trigger                                                        | Events                                       | Result                                                                       |
| -------------------------------------------------------------- | -------------------------------------------- | ---------------------------------------------------------------------------- |
| **View board**, a click around the panel, Escape, Android back | navigate to `/past-games/<id>`               | The saved game: step with ⏮ ◀ ▶ ⏭ or ← → Home End                            |
| The game is still being saved                                  | `GET /me/past-games/<id>` → `404` (no retry) | "Game not found. Try refreshing the page." (a refresh opens it once saved)   |
| **Back to lobby**                                              | navigate to `/lobby`                         | Create or join another game                                                  |
| Reopening the finished game's link later                       | `404` on join → `/past-games/<id>`           | Its replay (or "Game not found. Try refreshing the page." if it isn't yours) |

## Stage 11 — Past games and replay

| Trigger                | Events                                              | Result                                                                   |
| ---------------------- | --------------------------------------------------- | ------------------------------------------------------------------------ |
| Open **Past games**    | `GET /me/stats`, `GET /me/past-games?result&page`   | Record (played / won / lost / drawn) and 20 games per page, newest first |
| Filter / change page   | Address updates (`?result=win&page=2`), new request | Back/reload keep the filter                                              |
| Select a game          | `GET /me/past-games/<id>`                           | Replay with moves and both clocks after each move                        |
| Someone else's game id | `404 GAME_NOT_FOUND`                                | "This game is not in your past games."                                   |

## Stage 12 — Log out

**Log out** → session cleared in the page at once → `POST /api/auth/sign-out` (deletes this browser's
login row, removes the cookies; if the server is unreachable the page still shows logged out) →
Log in screen. The next login lands in the Lobby. Other devices stay logged in.

---

## Stage 13 — Playing the computer

A bot game is a normal game whose other seat is the computer (`bot` in every game message). The
server plays its moves through the same rules and clocks as a person's.

| Step  | Player does                         | Browser → server                  | Server → browser                                           | Player sees                                                                    |
| ----- | ----------------------------------- | --------------------------------- | ---------------------------------------------------------- | ------------------------------------------------------------------------------ |
| 13.1  | Opens the lobby                     | `GET /bots`, `GET /me/game`       | the catalogue; an active bot game if any                   | **Play vs computer**: Choose a level, or Continue                              |
| 13.2  | Picks a level and colour, **Start** | `POST /games/bot`                 | `201` game, already active                                 | the game page; settings remembered                                             |
| 13.3  | (the computer has White)            | —                                 | `game_state` with its first move                           | **Stockfish is thinking…**, then its move                                      |
| 13.4  | Moves                               | `move`                            | `game_state` (your move), later `game_state` (its reply)   | thinking line until the reply                                                  |
| 13.5  | **Take back** / Backspace           | `takeback`                        | `game_state` with fewer moves, `takebacks` + 1             | the position before your move; "Takebacks: N"                                  |
| 13.5a | **Hint** (first time: **Use hint**) | `request_hint`                    | `game_state` (`hintsLeft` − 1, `assisted`), then `hint`    | a blue arrow and "Hint: knight from g1 to f3"; gone on your move or a takeback |
| 13.6  | **Offer draw**                      | `offer_draw`                      | `game_state`: `drawOffer`, then a draw or the offer gone   | "considering…", then the result or "declined" (wait 5 moves)                   |
| 13.7  | Leaves the page                     | socket closes                     | the away countdown (5 min) starts                          | on return: a note that the clock kept running                                  |
| 13.8  | The game ends                       | —                                 | `game_state` finished (or `aborted` with `abortedBecause`) | result panel: **Play again**, **Change settings**, **Review**                  |
| 13.9  | **Play again**                      | `POST /games/bot` (same settings) | `201` new game                                             | the new game                                                                   |

Refusals on 13.2 and 13.9: `503 BOT_BUSY` (countdown from `Retry-After`), `409 GAME_IN_PROGRESS`
(any game of yours: **Go to your game**), `503 TOO_MANY_LIVE_GAMES` (a full server: the message, no countdown), `503 BOT_UNAVAILABLE`. The game is saved like any other and appears in
Past games under **Computer**.

## Event catalogue by source

A compact list of everything that can change a game, and where it comes from.

| Source                   | Events                                                                                                             |
| ------------------------ | ------------------------------------------------------------------------------------------------------------------ |
| Player via HTTP          | sign up, log in, refresh, log out, create game, join game, cancel waiting game, lists and replay                   |
| Player via WebSocket     | connect to `/ws/games/<id>`, `move`, `resign`, `offer_draw`, `accept_draw`, `decline_draw`, `takeback` (bot games) |
| Browser lifecycle        | page hidden/visible, tab closed, reload, network lost, retry/backoff, session ended (4409)                         |
| Server timers (per game) | creator away (60 s), first move (60 s), disconnect (60 s per player), clock reaches zero                           |
| Server timers (global)   | waiting-game cleanup (every 4 h), heartbeat ping (10 s)                                                            |
| Server lifecycle         | startup (DB check), graceful shutdown (close sockets 1001, wait for game saves), crash                             |
| Server → browser         | `authenticated`, `game_state`, `opponent_presence`, `error`, close codes 4000 / 4401 / 4404 / 4409 / 4429 / 1001   |
