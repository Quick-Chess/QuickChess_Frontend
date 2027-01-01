# Your data & privacy

What QuickChess stores about you, who can see it, and how long it's kept.

> [!TIP]
> **In short:** we store your account, your logins and your finished games. No ads, no
> tracking, and we never sell or share your data.

## What we store

| Data                  | What it includes                                              | Who can see it                              | Kept for                                                                                 |
| --------------------- | ------------------------------------------------------------- | ------------------------------------------- | ---------------------------------------------------------------------------------------- |
| **Account**           | Username, email, password (encrypted one-way, never readable) | You; opponents see your username            | Until your account is deleted                                                            |
| **Logins**            | One record per browser you're logged in on                    | Nobody                                      | 7 days after last use, or until you log out                                              |
| **Finished games**    | Players, result, every move with clock times                  | You and your opponent                       | Kept for your history                                                                    |
| **Games in progress** | The same, held temporarily on the server                      | Both players, and anyone with the game link | Until the game ends                                                                      |
| **Server logs**       | Pages and actions requested, username, network address        | QuickChess administrators                   | Retention period [being set](https://github.com/Quick-Chess/QuickChess_Backend/issues/9) |

**Emails:** we use your address to send the code that verifies it. Amazon Web Services delivers our
emails.

**Game analysis** runs on your device: the engine, the game's positions and the results stay in
your browser (its storage, `quickchess-analysis`), and nothing about it is sent to QuickChess.
Clearing the site's data in your browser removes them.

## Cookies

QuickChess only uses cookies that are needed to keep you logged in. They can't be read by
scripts on the page and are only sent over secure (HTTPS) connections.

| Name               | Purpose                                                    | Lasts         |
| ------------------ | ---------------------------------------------------------- | ------------- |
| `qc_access`        | Proves who you are on each request                         | 15 minutes    |
| `qc_refresh`       | Keeps you logged in without typing your password again     | 7 days        |
| `quickchess.muted` | Remembers if you turned sound off (stored in your browser) | Until cleared |

There are no advertising or analytics cookies.

## Who can see your games

- **Past games and your record:** only you, and your opponent for the games you played together.
- **Games in progress:** anyone with the game link. Links are random and practically impossible
  to guess.

## Your choices

- **Log out** to end your login on a browser.
- **Delete your account or get a copy of your data:** contact the QuickChess team. Doing this
  yourself in the app is [planned](https://github.com/Quick-Chess/QuickChess_Backend/issues/17).
  When an account is deleted, its games stay in the opponent's history under the old username.

---

_This page explains how QuickChess handles data today. It is not a legal privacy policy. Last updated 15 December 2026._
