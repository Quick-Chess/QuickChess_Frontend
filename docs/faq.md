# FAQ

Quick answers to common questions. Can't find yours? Check the [User guide](user-guide.md).

## Account

### I forgot my password

Password reset isn't available yet ([planned](https://github.com/Quick-Chess/QuickChess_Backend/issues/20)).
Please contact the QuickChess team.

### My verification code didn't arrive

Check your spam folder, then select **Resend code**. If you mistyped your email, sign up again with the
right one and another username.

### Can I change my username, email or password?

Not yet. Account settings are [planned](https://github.com/Quick-Chess/QuickChess_Frontend/issues/13).

### Why was I logged out?

You're logged out after 7 days without visiting, when you select **Log out**, or when you log in
on another device: an account is logged in on **one device at a time**. The login screen then
says "You signed in on another device", and a game in progress goes on there. Log in again;
your games and record are safe.

### Can two people play on one browser?

No: all tabs share one login. Use two devices, two browsers, or a private window.

## Starting a game

### My friend's link says "No live game with this ID"

The game was cancelled, usually because the creator left the waiting page for more than a
minute. Create a new game, send the new link, and keep the page open until your friend joins.

### "This game already has two players"

Someone else joined first. Ask for a new link.

### Play says "No opponent found in 5 minutes"

Nobody else pressed Play while you waited. Select **Try again**, or invite a friend with
**Private game**.

### My search ended by itself

Leaving the searching page, or losing the connection, ends the search: nobody is paired with a
player who isn't there. Select **Try again**.

### "Too many live games are being played"

The server is at capacity. Wait a few minutes and try again.

### "Enter an 8-character game ID"

Game IDs are exactly 8 characters and never contain `0`, `O`, `o`, `1`, `I` or `l`. Pasting
the whole link is easiest.

## Watching

### I can't find a friend's game in Spectate

Only public games are listed. A private game can't be watched, and a game still waiting for an
opponent shows only with **Hide waiting games** off.

### I clicked a game in Spectate and it says "Game not found"

The game ended between the list's refresh and your click. Finished public games can be replayed
from the players' profiles.

### I opened a friend's link and can't watch, only join

A game still waiting for its second player can only be joined from its link. To watch a waiting
game, find it in **Spectate** with **Hide waiting games** off (Spectators On games only).

### What does "Spectators On" mean?

Anyone signed in can watch the game live and replay it afterwards, and it shows on both players'
profiles. **Off**: only the two players see it. It is chosen when the game is created and can't be
changed.

## During a game

### I switched tabs and lost the game

Leaving the game page for more than a minute counts as leaving the game. This stops players
abandoning games. See [the 60-second rules](game-rules.md#the-60-second-rules).

### "Connection lost. Reconnecting…"

Your connection dropped and QuickChess is reconnecting automatically. You have one minute.
Reloading the page is safe: you'll return to the same position and clocks.

### My move appeared and then went back

The server didn't accept it, for example because it wasn't your turn or the game had already
ended. The message above the buttons explains why.

### The board is stuck and I can't move

This can happen if your connection drops just as you move. **Reload the page** to continue the
game. We're [fixing this](https://github.com/Quick-Chess/QuickChess_Frontend/issues/1).

### My clock lost a little more time than expected

The time your move takes to reach the server counts against your clock. Slow connections add a
little on each move.

### Where's the move list?

It appears after the game, in **Past games** (**View board** opens it). A live move list is
[planned](https://github.com/Quick-Chess/QuickChess_Frontend/issues/4).

## After a game

### How do I play the same opponent again?

There is no rematch: a game is over when it ends. Create a new game in the lobby and send your
opponent the link.

### My game isn't in Past games

It appears a few seconds after the game ends. If it's still missing after a minute, it couldn't
be saved ([known issue](https://github.com/Quick-Chess/QuickChess_Backend/issues/7)).

### My game ended when the site was updated

Games in progress currently end when the server restarts. We're
[working on it](https://github.com/Quick-Chess/QuickChess_Backend/issues/4).

## Playing the computer

### I don't see "Play vs computer" in the lobby

Games against the computer are switched off for now, or the computer is down for maintenance.
Games with friends work as usual.

### "The computer is busy with other games"

Only a few games against the computer can run at once. Wait for the countdown, then select
**Start game** again.

### "You're already playing a game" or "You already have a game waiting"

You can have one game at a time, against a person or the computer. Select **Go to your game**
(or **Your current game** in the lobby), then finish or resign it, or cancel it while nobody has
joined.

### Why doesn't my game against the computer count?

Games with takebacks or hints (marked **Assisted**) and aborted games are saved and replayable, but don't
count in your record. Your record against the computer is also kept apart from your record
against people.

### The game said "aborted"

Either the opening move wasn't played within 60 seconds, or the computer had a problem and
couldn't move. Nobody wins, and the game doesn't count. Select **Play again** for a new one.

## Sound

### I can't hear anything

Browsers only play sound after you click or tap the page. Also check **Sound on / off** next to
the game title, and your device volume.
