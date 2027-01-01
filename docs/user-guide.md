# User guide

Everything you can do in QuickChess, screen by screen.

## Your account

**Sign up** with:

- **Username:** 3–30 characters, no spaces. Not case-sensitive (`Alice` = `alice`). Opponents see it.
- **Email:** one you can open, never shown to other players.
- **Password:** 8–72 characters.

Then **enter the 6-digit code** we email you. It works for 10 minutes. After 3 wrong tries, or if it
doesn't arrive, select **Resend code**: only the newest code works. Closed the page? Log in with your
username and password, and we send a new code.

**Log in** with your username _or_ email. You stay logged in on that browser until you log out
or haven't visited for **7 days**. One device at a time: logging in on another device logs this
one out (and moves a game you're playing there).

> [!NOTE]
> All tabs in one browser share the same login. To play two accounts on one computer, use a
> second browser or a private window.

## The lobby

| Section               | What it does                                                                                                             |
| --------------------- | ------------------------------------------------------------------------------------------------------------------------ |
| **Your current game** | Return to the game you're waiting in or still playing                                                                    |
| **Play**              | Get paired with the next player who is looking for a game                                                                |
| **Private game**      | A game for a friend: pick White, Black or Random and Spectators On or Off, then **Create game**, and send the link or ID |
| **Spectate**          | Watch games being played right now                                                                                       |
| **Play vs computer**  | Play a computer character at the level you choose (see below)                                                            |
| **Have a code?**      | Paste a friend's game link or 8-character ID (like `k7Fq2xPa`)                                                           |

## Play: a game with whoever is looking

1. Select **Play** in the lobby.
2. If someone is already looking, the game starts at once (colour drawn at random, 10 minutes
   each).
3. Otherwise you see **Searching for an opponent…** with the time left (5 minutes). The game
   starts as soon as someone else presses Play. **Cancel search** stops looking.
4. Nobody in 5 minutes: **No opponent found in 5 minutes.** Select **Try again**, or go back to
   the lobby.

> [!NOTE]
> Stay on the searching page: leaving it, or losing the connection, ends the search. Play games
> can be watched live and replayed by anyone.

## Inviting a friend

1. After **Create game**, select **Copy link** and send it to your friend.
2. Stay on the game page while you wait. Switching apps briefly to send the link is fine.
   Changed your mind? **Cancel game** cancels it, and the link stops working.
3. When your friend opens the link (and logs in if needed), the game starts and you hear a sound.

> [!WARNING]
> If you leave the waiting page for more than **1 minute**, the game is cancelled. Leaving with
> the Back button or a menu link asks you first.

## One game at a time

You can have **one game** at a time: one waiting for an opponent, or one being played, against a
person or the computer, and you can't watch other games meanwhile. While you have one,
**Create game**, joining or opening another game and starting a game against the computer show a
popup: **Switch to it** (your game is waiting for an opponent) or **Go back to it** (it is being
played) takes you there, and **Not now** closes it. If you were watching a game when you started
yours, that page shows the same popup. Finish your game (or cancel it while nobody has joined),
then start the next one. **Your current game**, at the top of the lobby, takes you back to it:
logging in always opens the lobby, and your game waits there with **Continue** (or **Open** while
it waits for an opponent).

## Spectators On or Off

When you create a game (**Private game**, or **Play vs computer**), the **Spectators** switch says
who can see it. It starts **On**; you can't change it later. Games from **Play** always have
Spectators On.

- **Spectators On:** anyone signed in can **watch it live** (from **Spectate**, or a link to the
  game being played) and replay it afterwards. Players see how many people are watching
  ("3 watching"), never who.
- **Spectators Off:** only the players can see the game.

**Opening someone's link or code:**

- A game still waiting for an opponent: **Join this game?** asks once, then you play. There is
  no watching from a link: waiting games are watched from **Spectate**.
- A game being played with Spectators On: you watch it at once.
- A game being played with Spectators Off: you see "This game is private."

**Watching:** you see the board, both players and their clocks, live. You can't move, offer
draws or resign, and there's no analysis: that is for the players. **Flip board** shows the game
from Black's side. Watching a game that is still waiting for an opponent, you can't take the
empty seat: you see the game as soon as it starts. If its player cancels it (or leaves) first,
you see "This game was closed" at once, with **Back to Spectate** and **Back to lobby**. A game can have up to 50 people watching.

**Spectate:** **Spectate** in the lobby lists the games with Spectators On being played right now, the most
watched first: the players, "vs computer" for a game against the computer, the time, the moves
played and how many are watching. Select **Spectate** on a game to watch it. **Hide waiting
games** (on at first, remembered on this device) leaves out games still waiting for an opponent.
The list refreshes every 10 seconds.

**After the game:** it stays as it was created. The result screen, Past games and the replay
say **Spectators On** or **Off**:

- **Spectators On · on both players' profiles:** anyone signed in can replay it, at
  `/games/<id>/replay`. **Copy replay link** on the result screen copies that address.
- **Spectators Off · only you two can see it:** only the two players, in their Past games. It counts in
  your record, as a number, and is never listed anywhere.

**Replaying someone's public game:** the board, the moves (buttons, the arrow keys, or swipe the
board on a phone), both players, the result and when it was played. There is no analysis: only
the two players can analyse a game, from their Past games. Opening a replay of a game you played
takes you to your own Past games page, which has the analysis. A game that is private, or doesn't
exist, says "This game isn't available."

## Player profiles

Click or tap a username (in a game, the result screen, Past games, or a replay) to open that
player's profile, at `/players/<username>`:

- the username and when they joined;
- their record against people and against the computer: games, wins, losses, draws and the share
  won (private games count too; aborted games and games with takebacks or hints don't);
- their **public games**, newest first: 20 at a time, then **Load more**. Each opens its replay.

Your own profile looks the same, and lists only your public games: all your games are in Past
games. The computer has no profile. A player who is banned, or a name nobody has, shows "No
player with this name."

## Playing a game

- **Move:** drag a piece, or click it and then click the target. Dots show legal moves; rings
  show captures.
- **Promotion:** when a pawn reaches the last rank, choose the new piece.
- **First move:** White has **60 seconds** to move first. No clock runs until then.
- **Clocks:** only the side to move loses time. A clock turns red under 30 seconds.
- **Check:** the king glows red.
- **Sound:** select **Sound on / off** next to the game title. Your choice is remembered.

### Draw and resign

- **Offer draw** (after the first move). Your opponent can accept or decline. Any move cancels
  the offer.
- **Resign** asks you to confirm, then your opponent wins.

### Stay connected

> [!IMPORTANT]
> Leaving the game page counts as being away: closing the tab, switching tabs or apps, or
> losing internet. **Come back within 1 minute or you lose.** Your clock keeps running while
> you're away.

When you return, you reconnect automatically to the same position. While the page connects, it shows "Connecting to the game…"; after a dropped connection the board stays but is locked until you're back. A move the server never received goes back after 5 seconds ("Move not delivered. Try again."): just play it again. If your opponent leaves,
you'll see a countdown; if they don't return, you win. The dot next to their name shows whether
they're online.

## After the game

The result panel shows who won and why. The game is over: its connection closes. From there:

- **View board:** opens the game in **Past games**, where you can step through every move with
  the buttons or the ← → keys. A click on the dark area around the panel, Escape and the Android
  back button do the same.
- **Back to lobby:** start or join another game. To play the same opponent again, create a game
  and send them the link.

If the game was saved only a moment ago, Past games may say **"Game not found. Try refreshing the
page."**: refresh and it opens.

## Playing the computer

No friend online? Play one of the computer's **characters**. Each plays at its own level and in
its own style. They are all **Stockfish**, a strong free chess engine.
You need to be logged in.

> [!NOTE]
> If **Play vs computer** isn't in the lobby, games against the computer are switched off for
> now.

### Start a game

1. In the lobby, select **Choose a level** on the **Play vs computer** card.
2. Pick your **opponent**, from level 1 (about 400 Elo) to level 8 (full strength). Select
   **About** on a card to read about that character.

   | Level | Character | About Elo | Style      |
   | ----- | --------- | --------- | ---------- |
   | 1     | Pip       | 400       | Aggressive |
   | 2     | Bramble   | 700       | Solid      |
   | 3     | Juno      | 1000      | Tactical   |
   | 4     | Ferris    | 1350      | Positional |
   | 5     | Vera      | 1650      | Aggressive |
   | 6     | Atlas     | 2000      | Solid      |
   | 7     | Orion     | 2400      | Balanced   |
   | 8     | Zenith    | full      | Balanced   |

   The **style** changes how a character plays, not how strong it is. An aggressive one likes
   checks, captures and pushing pawns at your king; a solid one likes castling and even trades; a
   tactical one looks for checks and captures; a positional one prefers quiet improving moves.
   It only picks among moves about as good as the engine's own choice. Orion and Zenith always
   play the engine's move.

3. Pick your colour: **White**, **Black** or **Random**.
4. Select **Start game**. The game begins at once; if the computer has White, it moves first.

Games against the computer are **10 minutes per player**. Your settings are remembered for next
time.

**Custom:** choose the **Custom** card (or open **Advanced** and tick **Use an exact strength
instead of a level**) to set an
exact **Elo** (the range Stockfish supports, about 1320–3190) and a **think time per move**
(0.2–1.5 s).

### During the game

- **Vera is thinking…** (with your opponent's name) shows while it's the computer's move, and its
  face glows. Its clock runs like yours.
- **Take back** undoes your last move (and the computer's reply, if it has moved). You can also
  press **Backspace** with the board selected. A game with takebacks is saved but doesn't count
  in your record.
- **Hint** shows the computer's best move for you: a blue arrow on the board, and the move in
  words ("Hint: knight from g1 to f3"). You have **3 hints per game**; the button shows how many
  are left. It works on your move only, and the hint disappears when you move or take back. The
  first time, the app asks before using one, because a game with a hint doesn't count in your
  record (tick **Don't ask again** to skip the question on this device). If the computer is busy,
  the hint isn't used up: **Try again**.
- **Assisted** shows next to the game's name once you've used a takeback or a hint.
- **No draw offers** against the computer. A game can still end in a draw by itself: stalemate,
  the same position three times, 50 moves without a capture or a pawn move, or too few pieces
  left to checkmate. **Resign** works as in any game.
- **Away:** you have **5 minutes** to come back if you leave the page (or, in the app, switch to
  another app or lock the phone). Your clock keeps running. When you're back, a note says what the
  computer played meanwhile; if the game ended while you were away, you see how it finished in
  **Past games**.

### After the game

- **Play again:** a new game with the same settings, in one click.
- **Change settings:** back to the setup, filled in with this game's settings.
- **Review:** step through the moves.

You can play one game against the computer at a time; if you already have one, the setup offers to continue it.

## Past games

Open **Past games** in the top menu to see:

- Your record, in two cards: **vs people** and **vs computer**. Aborted games and games with
  takebacks or hints don't count.
- Every finished game, newest first, filterable by result and by opponent (**All**, **People**,
  **Computer**). Games against the computer show the character and level, and an **Assisted** badge when
  takebacks or hints were used.
- A move-by-move **replay** of any game, with both clocks.

## Analysing a game

**Analyse this game** on any past game's replay (or **Analyse** on the result panel after a game
against the computer) goes through every move with Stockfish **on your own device**. Nothing is
sent to the server, and it works for games against people too.

- A bar shows the progress ("Analysing move 23 of 61"); results appear as they come. **Stop**
  keeps what is done and **Continue** carries on. Analysis pauses while the page is hidden, and
  when your battery is low and not charging (where the browser tells).
- Each move gets a mark: **Book** ▤ (an opening move the engine rates among its top three),
  **Best** ★, **Excellent** !, **Good** ✓, **Inaccuracy** ?!, **Mistake** ? or **Blunder** ??.
- **Accuracy** for each player, with their inaccuracies, mistakes and blunders.
- The **evaluation bar** beside the board, the **graph** of the whole game (tap a point to jump
  there; ← → step through the moves), the engine's best move as an arrow and its main line.
- **Key moments:** the biggest swings, to jump to.
- **How accuracy is calculated:** for every position the engine estimates each side's chance of
  winning. A move's accuracy comes from how much of that chance it gave away (none: 100 %; 10
  points: about 64 %), and a player's accuracy is the average over their moves. Under 2 points lost
  is Excellent, under 5 Good, under 10 an Inaccuracy, under 20 a Mistake, more a Blunder.

A game of 60 moves takes up to about a minute on a phone. The result is saved on your device, so
opening it again is instant; **Re-analyse deeper** runs it again with more time per move. On a
device that can't run the engine you'll see "Analysis isn't available on this device".

## Insights

**Insights** (in the header, once you're logged in) shows how QuickChess is doing: players
online, live games, sign-ups, how games end, the busiest hours, the server's health and which
apps people use. It shows counts only, never anyone's name. Pick **24 h**, **7 days** or
**30 days**; the numbers refresh by themselves every 15 seconds while the page is open, and
every chart has a **Table** button that shows the same numbers as a table.

## Limits

- When the server is busy you may see "Too many live games". Wait a few minutes; joining a
  friend's game still works.
- A game in progress can end if the server restarts for an update. Finished games are always kept.

Need help? See the [FAQ](faq.md).

## Credits

Games against the computer are played by [Stockfish](https://stockfishchess.org), free and
open-source software under the [GNU General Public License v3](https://www.gnu.org/licenses/gpl-3.0.html).
Its source code is at [github.com/official-stockfish/Stockfish](https://github.com/official-stockfish/Stockfish).
QuickChess runs it on its server; it isn't modified.

The app also includes [Stockfish.js](https://github.com/nmrugg/stockfish.js) 19.0.2 (by Nathan Rugg
and Chess.com), a WebAssembly build of Stockfish that runs on your own device, never during a game,
for analysing finished games. It is free software under the same licence, shipped unchanged with
its licence text; its exact source is
[release v19.0.2](https://github.com/nmrugg/stockfish.js/releases/tag/v19.0.2).
