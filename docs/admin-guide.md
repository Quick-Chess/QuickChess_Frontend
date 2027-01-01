# Admin guide

The admin area: the server's numbers right now, its logs, and the accounts. Only for accounts
with the admin role, on the website.

## Getting in

- **Sign in like any player.** There is no separate admin login: an admin account can also play.
  The first admin is created by the server from its settings; the admin area can't create admins
  or change roles.
- **Admin** appears in the header once you're signed in as an admin. It opens **/admin**.
- Signed in as a player, **/admin** says "This account isn't an admin". Nothing is shown, and
  you stay signed in.
- Signed out (or your session ended), **/admin** opens the login screen, then brings you back to
  the admin page you were on, filters included.
- If your admin role is taken away while a page is open, the next refresh says "This account
  isn't an admin".
- The admin area is for the website. The Android app doesn't show the **Admin** link.

## Overview

**/admin** shows this server's numbers at this moment (they start from zero when the server
restarts):

| Number                   | What it is                                                |
| ------------------------ | --------------------------------------------------------- |
| Live games               | Games waiting or being played, against the server's limit |
| Being played             | Games that have started                                   |
| Waiting for an opponent  | Games created but not joined yet                          |
| Public games             | Live games anyone signed in may watch                     |
| Players with a game open | Players connected to a game now                           |
| Spectators               | People watching public games, each counted once per game  |
| Server up for            | How long the server has run, and when it started          |
| Games started / finished | Since the server started                                  |

The numbers refresh every 10 seconds while the tab is visible. **Refresh every 10 s** turns this
off; **Refresh** asks at once. The line next to it says how fresh the numbers are, or that
refreshing is paused.

## Logs

**/admin/logs** shows what the server wrote down: every request, and every warning and error.

**Filters**, in one row above everything they apply to:

- **Range:** the last hour, 24 hours, 7 days or 30 days.
- **Level:** info, warnings, or errors (errors include fatal ones).
- **Service:** the part of the server that wrote the entry (`http`, `games`, `auth`, …).
- **Search:** any text in an entry, such as a username, a request id or a game id. Press
  **Search** or Enter; **Clear** removes it.

The filters are part of the page's address, so you can reload the page, bookmark it, or send the
link to another admin. **Back** undoes the last change.

**The numbers** compare the range with the period of the same length just before it (for
example "+20% vs previous 24 h"). For errors, warnings and response time, a rise shows red.

- **Entries, errors, warnings, requests.**
- **Response time (p95):** 95% of requests were answered within this time.
- **Players:** signed-in players who appear in the entries.

**The charts** show the entries (by level) and the response time (the median and 95%) over the
range. **Table** shows the same numbers as a table.

**The tables:**

- **Errors and warnings:** the most frequent ones, errors first. **Show** lists their entries.
- **Endpoints:** the most used addresses, with how many requests failed and the response time.
  Every game's address counts as one (`/games/:id`).
- **Services:** select one to show only its entries; select it again to show all.

**The entries** are listed newest first, 50 at a time; **Load older** shows the next 50. Select an
entry to see everything saved with it. **Show this request**, **Show this player** and **Show
this game** search for the other entries of the same request, player or game.

## Users

**/admin/users** lists every account, newest first, 20 a page. Search by part of a username.

Each account shows its username, email, the day it joined, and its status: **Active**, or
**Banned** with the reason and when the ban ends.

| Action           | What it does                                                                                               |
| ---------------- | ---------------------------------------------------------------------------------------------------------- |
| **Ban**          | Asks for a reason and a length (1, 7 or 30 days, or until lifted). The player can't sign in until it ends. |
| **Unban**        | Lifts the ban at once.                                                                                     |
| **End sessions** | Signs the player out on every device, without a ban. Asks first. They can sign in again at once.           |

- **The reason is shown to the player** when they try to sign in, for example "Your account is
  suspended until 30 Dec 2026: cheating". Write it for them.
- **Banning also signs them out everywhere.** A game they are playing stays connected until the
  connection drops; they can't reconnect, so leaving loses the game by the usual disconnect rule.
- **An expired ban** is cleared the next time they sign in.
- **Admins can't be banned or signed out here**, yourself included.
- Every action is logged with your username (see **Logs**, service `admin`).

## Good to know

- The numbers and logs come from the one server: there is no history beyond what the logs keep.
- The test server never saves logs, so **Logs** is empty there.
