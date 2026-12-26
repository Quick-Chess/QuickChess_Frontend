# Product requirements (PRD)

| Field        | Value                                                                                                                                                     |
| ------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Product      | QuickChess, real-time online chess                                                                                                                        |
| Status       | v1 live (friend games); v1.1 hardening; v2 bots planned                                                                                                   |
| Last updated | 15 December 2026                                                                                                                                          |
| Tracking     | [Backend issues](https://github.com/Quick-Chess/QuickChess_Backend/issues) · [Frontend issues](https://github.com/Quick-Chess/QuickChess_Frontend/issues) |

> [!TIP]
> **In short:** QuickChess is the fastest way to start a fair, timed chess game with a friend. v1 is live; v1.1 makes it robust; v2 adds play against the computer; v3 adds account features, ratings and matchmaking.

## 1. Summary

QuickChess lets two people play a fair, timed game of chess in the browser within seconds: create
a game, send the link, play. The server is the single judge of moves, clocks and results, so the
game is fair even when a connection is poor or a browser is modified.

## 2. Problem and opportunity

Friends who want a quick game online today must pick between large platforms (accounts, ads,
ratings pressure, many settings) and basic boards with no clock or no rules enforcement.
QuickChess targets the gap: **the fastest path from "want to play" to a fair timed game with a
friend**, with a clean history of your games.

## 3. Goals and non-goals

**Goals**

1. A friend game starts in under 30 seconds from opening the app (logged-in user).
2. Every result is correct and explainable: clocks, draws and absences are judged by the server.
3. Games survive everyday network trouble (refresh, brief loss of signal) without unfair losses.
4. Every finished game is kept and can be replayed.
5. (v2) A player can practise against a computer opponent at a chosen strength, any time.

**Non-goals (for now)**

- Ratings, tournaments, puzzles, lessons, chess variants.
- Native mobile apps (the web app must work well on phones).
- Monetisation.

## 4. Users

| Persona            | Need                                                       |
| ------------------ | ---------------------------------------------------------- |
| **Casual friend**  | Plays occasionally with someone they know; wants no setup  |
| **Regular player** | Plays several games a week; cares about history and record |
| **Practiser** (v2) | Wants a game when no friend is online; chooses difficulty  |
| **Administrator**  | Watches health, errors and load; creates admin accounts    |

## 5. Current scope (v1, shipped)

| Area       | Capability                                                                                                       |
| ---------- | ---------------------------------------------------------------------------------------------------------------- |
| Accounts   | Sign up, log in with username or email, stay logged in 7 days from last use, log out per device                  |
| Games      | Create with colour choice, share link or ID, join, cancel before anyone joins, your current game (one at a time) |
| Play       | Drag or click moves, legal-move hints, promotion chooser, check highlight, sounds, live clocks                   |
| Rules      | Full chess rules, automatic draws, 10+0 clock, 60 s opening-move rule, 60 s disconnect rule                      |
| Social     | Draw offers, resign, opponent presence                                                                           |
| History    | Past games (filter, pages), win/loss/draw record, move-by-move replay with clocks                                |
| Operations | Health checks, structured logs saved to the database, admin dashboard, live-game capacity limit                  |

The detailed behaviour is in the [How a game works](user-event-journey.md).

## 6. Functional requirements

Priority: **P0** must have for launch quality, **P1** should have, **P2** nice to have. Status:
✅ done, 🟡 partly, ⬜ not started.

### 6.1 Accounts and sessions

| ID   | Requirement                                                                     | Priority | Status |
| ---- | ------------------------------------------------------------------------------- | -------- | ------ |
| AC-1 | Sign up with unique username and email; password 8–72 characters                | P0       | ✅     |
| AC-2 | Log in with username or email; same error for unknown user and wrong password   | P0       | ✅     |
| AC-3 | Sessions in httpOnly cookies, renewed by the server as used; 7 days idle logout | P0       | ✅     |
| AC-4 | Limit login and sign-up attempts (brute force)                                  | P0       | ⬜     |
| AC-5 | Ending a session also ends its live game connection                             | P0       | ⬜     |
| AC-6 | Password reset by email                                                         | P1       | ⬜     |
| AC-7 | Email verification                                                              | P1       | ⬜     |
| AC-8 | Change password / email; log out everywhere                                     | P1       | ⬜     |
| AC-9 | Delete account and export my data                                               | P1       | ⬜     |

### 6.2 Creating and joining games

| ID   | Requirement                                                               | Priority | Status |
| ---- | ------------------------------------------------------------------------- | -------- | ------ |
| GM-1 | Create a game choosing White, Black or Random; get an unguessable link    | P0       | ✅     |
| GM-2 | Join by link or ID; opening your own link is harmless                     | P0       | ✅     |
| GM-3 | Cancel a game nobody joined; auto-remove when the creator leaves for 60 s | P0       | ✅     |
| GM-4 | Server capacity limit with a clear message                                | P0       | ✅     |
| GM-5 | Limit how many games one user can create in a period                      | P1       | ⬜     |
| GM-6 | Choose a time control (e.g. 3+2, 5+0, 10+0, 15+10)                        | P1       | ⬜     |

### 6.3 Playing

| ID    | Requirement                                                      | Priority | Status                                                                          |
| ----- | ---------------------------------------------------------------- | -------- | ------------------------------------------------------------------------------- |
| PL-1  | Server validates every move; illegal moves refused with a reason | P0       | ✅                                                                              |
| PL-2  | Server-authoritative clocks; display corrected on every update   | P0       | ✅                                                                              |
| PL-3  | All standard endings detected automatically                      | P0       | ✅                                                                              |
| PL-4  | Opponent presence and 60 s reconnect window                      | P0       | ✅                                                                              |
| PL-5  | A move made during a connection drop never blocks the player     | P0       | 🟡 ([Frontend #1](https://github.com/Quick-Chess/QuickChess_Frontend/issues/1)) |
| PL-6  | Warn before leaving an active game                               | P0       | ⬜                                                                              |
| PL-7  | Live move list (SAN) during play                                 | P1       | ⬜                                                                              |
| PL-8  | Lag compensation for clocks                                      | P1       | ⬜                                                                              |
| PL-9  | Throttle repeated draw offers                                    | P2       | ⬜                                                                              |
| PL-10 | Premoves, low-time warning sound                                 | P2       | ⬜                                                                              |

### 6.4 After the game

| ID   | Requirement                                                                          | Priority | Status                                                                                  |
| ---- | ------------------------------------------------------------------------------------ | -------- | --------------------------------------------------------------------------------------- |
| AF-1 | Result panel with reason; View board opens the saved game (no rematch, backend #177) | P0       | ✅                                                                                      |
| AF-2 | Every finished game saved with moves and clocks                                      | P0       | 🟡 (no retry: [Backend #7](https://github.com/Quick-Chess/QuickChess_Backend/issues/7)) |
| AF-3 | Past games list, filters, record, replay                                             | P0       | ✅                                                                                      |
| AF-4 | Download a game as PGN                                                               | P1       | ⬜                                                                                      |

## 7. Non-functional requirements

| ID   | Requirement                                                                                   | Status                                                                                    |
| ---- | --------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------- |
| NF-1 | **Fairness:** no client can change the position, clocks or result                             | ✅                                                                                        |
| NF-2 | **Latency:** a move reaches the opponent in < 200 ms (same region), server handling < 5 ms    | 🟡 (long games: [Backend #3](https://github.com/Quick-Chess/QuickChess_Backend/issues/3)) |
| NF-3 | **Resilience:** one client cannot degrade other games (rate limits, bounded work per message) | ⬜                                                                                        |
| NF-4 | **Durability:** a deploy or crash does not end live games                                     | ⬜ ([Backend #4](https://github.com/Quick-Chess/QuickChess_Backend/issues/4))             |
| NF-5 | **Security:** OWASP top 10 covered; CSRF and XSS protections; secrets only in the environment | 🟡                                                                                        |
| NF-6 | **Privacy:** documented data, retention periods, deletion on request                          | 🟡 ([Your data](privacy-and-data.md))                                                     |
| NF-7 | **Accessibility:** WCAG 2.1 AA for all pages; keyboard play                                   | 🟡                                                                                        |
| NF-8 | **Observability:** logs, health checks, alerts on errors and capacity                         | 🟡 (no alerts)                                                                            |
| NF-9 | **Quality:** automated tests for rules, API and UI; SQL tested against a real database        | 🟡                                                                                        |

## 8. Roadmap

### Phase 1 — Hardening (v1.1)

Milestone **v1.1 — Hardening** (target January 2027). Fix the critical and high issues in [Known issues](issues.md): per-game chess state and message
rate limits (C1), live games that survive restarts (C2), session checks on the WebSocket (H1), the
stuck-move bug (H2), login and creation rate limits (H3), real client IPs (H4), leave-game warning
(H5). Then the medium items.

**Exit criteria:** no open critical or high issue; a load test with the target number of
concurrent games and one abusive client keeps every move under 200 ms.

### Phase 2 — Play against a bot (v2)

Milestone **v2 — Play vs computer** (target March 2027): [Backend #16](https://github.com/Quick-Chess/QuickChess_Backend/issues/16), [Frontend #9](https://github.com/Quick-Chess/QuickChess_Frontend/issues/9). Time controls (GM-6) move into this phase because bot games use them.

**User story:** _As a player with no friend online, I want to start a game against the computer at
a strength I choose, so I can play or practise any time._

| ID    | Requirement                                                                                    | Priority | Issues                                                                                                                                                                                                              |
| ----- | ---------------------------------------------------------------------------------------------- | -------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| BOT-1 | "Play vs computer" in the lobby: choose strength and colour, game starts at once               | P0       | [BE #62](https://github.com/Quick-Chess/QuickChess_Backend/issues/62), [FE #59](https://github.com/Quick-Chess/QuickChess_Frontend/issues/59)                                                                       |
| BOT-2 | Engine: Stockfish, moves validated by the same server rules as human games                     | P0       | [BE #59](https://github.com/Quick-Chess/QuickChess_Backend/issues/59), [BE #60](https://github.com/Quick-Chess/QuickChess_Backend/issues/60), [BE #63](https://github.com/Quick-Chess/QuickChess_Backend/issues/63) |
| BOT-3 | Several named strength levels (Beginner → Master)                                              | P0       | [BE #93](https://github.com/Quick-Chess/QuickChess_Backend/issues/93), [BE #148](https://github.com/Quick-Chess/QuickChess_Backend/issues/148)                                                                      |
| BOT-4 | The bot never loses by "disconnect" or "no first move"; it answers within a bounded think time | P0       | [BE #61](https://github.com/Quick-Chess/QuickChess_Backend/issues/61)                                                                                                                                               |
| BOT-5 | Bot thinking runs off the main server thread with a capped engine pool                         | P0       | [BE #59](https://github.com/Quick-Chess/QuickChess_Backend/issues/59), [BE #63](https://github.com/Quick-Chess/QuickChess_Backend/issues/63) (load test)                                                            |
| BOT-6 | Bot games saved and replayable; shown as "vs Stockfish (level)"                                | P1       | [BE #62](https://github.com/Quick-Chess/QuickChess_Backend/issues/62), [FE #61](https://github.com/Quick-Chess/QuickChess_Frontend/issues/61)                                                                       |
| BOT-7 | Bot games counted separately from games against people in the record                           | P1       | [BE #62](https://github.com/Quick-Chess/QuickChess_Backend/issues/62), [FE #61](https://github.com/Quick-Chess/QuickChess_Frontend/issues/61)                                                                       |
| BOT-8 | Bot accepts or declines draw offers by evaluation                                              | P2       | [BE #61](https://github.com/Quick-Chess/QuickChess_Backend/issues/61), [FE #60](https://github.com/Quick-Chess/QuickChess_Frontend/issues/60)                                                                       |

**Decisions** (agreed 20 and 22 Dec 2026, [Backend #16](https://github.com/Quick-Chess/QuickChess_Backend/issues/16)):

- **Engine on the server:** native Stockfish in a small, capped pool of processes. The server
  stays the only judge of moves, clocks and results. Post-game analysis will run Stockfish on
  the device ([FE #129](https://github.com/Quick-Chess/QuickChess_Frontend/issues/129)).
- **Time control:** 10 minutes per player, no increment, for now; bot games join the general
  time-control list later (GM-6).
- **The record:** bot games have their own record, apart from games against people. Aborted
  games and Assisted games (takebacks or hints) are saved and replayable but don't count.
- **Strength:** both: 8 named levels (Beginner ≈400 → Maximum), and Advanced with an exact Elo
  and a think time.
- **Practice help:** takebacks and hints (3 per game; BE #142, FE #128) now; named characters
  and post-game analysis in the same release (BE #141; FE #127, #130).

### Phase 3 — Accounts and growth

Milestone **v3 — Accounts & growth** (target May 2027).

Password reset and email verification (AC-6, AC-7), account management (AC-8, AC-9), time
controls (GM-6), live move list (PL-7), PGN export (AF-4), then ratings and matchmaking with
strangers.

## 9. Success metrics

| Metric                                     | Target              |
| ------------------------------------------ | ------------------- |
| Time from "Create game" to opponent joined | median < 60 s       |
| Games that end by `disconnected`           | < 5 % of games      |
| Finished games successfully saved          | > 99.9 %            |
| Server errors (5xx) per 1,000 requests     | < 1                 |
| (v2) Bot games per weekly active user      | tracked from launch |

## 10. Risks

| Risk                                     | Mitigation                                          |
| ---------------------------------------- | --------------------------------------------------- |
| Deploys end live games                   | Persist live games (Phase 1)                        |
| Abuse: password guessing, message floods | Rate limits, bounded work per message (Phase 1)     |
| Bot CPU cost overloads the server        | Engine pool with a cap, think-time limits (Phase 2) |
| Unfair losses on poor connections        | 60 s reconnect window; lag compensation (Phase 3)   |
