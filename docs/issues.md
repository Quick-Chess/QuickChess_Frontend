# Known issues

What we're fixing and building next. Every item is tracked on GitHub with full details,
reproduction steps and the planned fix.

> [!NOTE]
> **Full tracker:** [Backend issues](https://github.com/subhrajeetDan/QuickChess_Backend/issues) · [Frontend issues](https://github.com/subhrajeetDan/QuickChess_Frontend/issues). This page is a summary from
> the December 2026 review; GitHub always has the latest status.

## What players may notice

| Issue                                                     | What to do for now                         | Tracking                                                                     |
| --------------------------------------------------------- | ------------------------------------------ | ---------------------------------------------------------------------------- |
| The board can freeze after a move if the connection drops | Reload the page; the game continues        | [Frontend #1](https://github.com/subhrajeetDan/QuickChess_Frontend/issues/1) |
| No warning before leaving a game in progress              | Use the Back button carefully during games | [Frontend #2](https://github.com/subhrajeetDan/QuickChess_Frontend/issues/2) |
| Games in progress end when the server restarts            | Finished games are always kept             | [Backend #4](https://github.com/subhrajeetDan/QuickChess_Backend/issues/4)   |
| A finished game can rarely be missing from Past games     | None; we're adding automatic retries       | [Backend #7](https://github.com/subhrajeetDan/QuickChess_Backend/issues/7)   |

## Fix first (P0)

| Issue                                                      | Severity    | Tracking                                                                     |
| ---------------------------------------------------------- | ----------- | ---------------------------------------------------------------------------- |
| One player can slow down every game by flooding moves      | 🔴 Critical | [Backend #3](https://github.com/subhrajeetDan/QuickChess_Backend/issues/3)   |
| No message rate limit on the game connection               | 🔴 Critical | [Backend #1](https://github.com/subhrajeetDan/QuickChess_Backend/issues/1)   |
| The game connection doesn't re-check the login             | 🟠 High     | [Backend #2](https://github.com/subhrajeetDan/QuickChess_Backend/issues/2)   |
| No limit on login, sign-up or game-creation attempts       | 🟠 High     | [Backend #5](https://github.com/subhrajeetDan/QuickChess_Backend/issues/5)   |
| Real visitor IP addresses aren't recorded behind the proxy | 🟠 High     | [Backend #6](https://github.com/subhrajeetDan/QuickChess_Backend/issues/6)   |
| A move can stay "pending" and lock the board               | 🟠 High     | [Frontend #1](https://github.com/subhrajeetDan/QuickChess_Frontend/issues/1) |

## Next (P1–P2)

| Issue                                            | Severity    | Tracking                                                                     |
| ------------------------------------------------ | ----------- | ---------------------------------------------------------------------------- |
| Games in progress don't survive a restart        | 🔴 Critical | [Backend #4](https://github.com/subhrajeetDan/QuickChess_Backend/issues/4)   |
| No warning before leaving an active game         | 🟠 High     | [Frontend #2](https://github.com/subhrajeetDan/QuickChess_Frontend/issues/2) |
| Failed game saves aren't retried                 | 🟡 Medium   | [Backend #7](https://github.com/subhrajeetDan/QuickChess_Backend/issues/7)   |
| A crash shows a blank page (no error screen)     | 🟡 Medium   | [Frontend #3](https://github.com/subhrajeetDan/QuickChess_Frontend/issues/3) |
| Admin logout doesn't end the admin session       | 🟡 Medium   | [Backend #8](https://github.com/subhrajeetDan/QuickChess_Backend/issues/8)   |
| Server logs are kept forever                     | 🟡 Medium   | [Backend #9](https://github.com/subhrajeetDan/QuickChess_Backend/issues/9)   |
| Past games query needs a better index            | 🟡 Medium   | [Backend #10](https://github.com/subhrajeetDan/QuickChess_Backend/issues/10) |
| Database code isn't tested against real Postgres | 🟡 Medium   | [Backend #12](https://github.com/subhrajeetDan/QuickChess_Backend/issues/12) |
| Large first download; missing security headers   | 🟢 Low      | [Frontend #6](https://github.com/subhrajeetDan/QuickChess_Frontend/issues/6) |

## Later (P3)

| Issue                                                  | Severity | Tracking                                                                     |
| ------------------------------------------------------ | -------- | ---------------------------------------------------------------------------- |
| Draw offers can be repeated to annoy the opponent      | 🟢 Low   | [Backend #11](https://github.com/subhrajeetDan/QuickChess_Backend/issues/11) |
| Small correctness fixes (IDs, timeout draws)           | 🟢 Low   | [Backend #13](https://github.com/subhrajeetDan/QuickChess_Backend/issues/13) |
| Small robustness fixes in the app                      | 🟢 Low   | [Frontend #5](https://github.com/subhrajeetDan/QuickChess_Frontend/issues/5) |
| Document the same-domain requirement for login cookies | 🟢 Low   | [Backend #14](https://github.com/subhrajeetDan/QuickChess_Backend/issues/14) |

## Coming soon

| Feature                                       | Milestone | Tracking                                                                                                                                                                                                                     |
| --------------------------------------------- | --------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| ♟ **Play against the computer (Stockfish)**   | v2        | [Backend #16](https://github.com/subhrajeetDan/QuickChess_Backend/issues/16) · [Frontend #9](https://github.com/subhrajeetDan/QuickChess_Frontend/issues/9)                                                                  |
| Choose your time control                      | v2        | [Backend #22](https://github.com/subhrajeetDan/QuickChess_Backend/issues/22) · [Frontend #14](https://github.com/subhrajeetDan/QuickChess_Frontend/issues/14)                                                                |
| Forgot password and email verification        | v3        | [Backend #20](https://github.com/subhrajeetDan/QuickChess_Backend/issues/20) · [Frontend #8](https://github.com/subhrajeetDan/QuickChess_Frontend/issues/8)                                                                  |
| Account settings, data export, delete account | v3        | [Backend #15](https://github.com/subhrajeetDan/QuickChess_Backend/issues/15) · [Frontend #13](https://github.com/subhrajeetDan/QuickChess_Frontend/issues/13)                                                                |
| Live move list, PGN download, premoves        | v3        | [Frontend #4](https://github.com/subhrajeetDan/QuickChess_Frontend/issues/4) · [#11](https://github.com/subhrajeetDan/QuickChess_Frontend/issues/11) · [#12](https://github.com/subhrajeetDan/QuickChess_Frontend/issues/12) |
| Keyboard play and screen-reader support       | v3        | [Frontend #7](https://github.com/subhrajeetDan/QuickChess_Frontend/issues/7)                                                                                                                                                 |
| Ratings and online matchmaking                | v3        | [Backend #21](https://github.com/subhrajeetDan/QuickChess_Backend/issues/21) · [Frontend #10](https://github.com/subhrajeetDan/QuickChess_Frontend/issues/10)                                                                |

**Milestones:** v1.1 Hardening (January 2027) → v2 Play vs computer (March 2027) → v3 Accounts &
growth (May 2027).

## Reporting a problem

Found something that isn't listed? Open an issue in the [frontend tracker](https://github.com/subhrajeetDan/QuickChess_Frontend/issues/new) with what
you did, what you expected, and what happened.
