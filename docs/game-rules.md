# Game rules

QuickChess uses standard chess rules, plus a few rules for online play. The server judges every
move and result, so the game is fair for both players.

> [!TIP]
> **In short:** 10 minutes each, no time added per move. White has 60 seconds to make the first
> move. Leaving the game for more than a minute loses it.

## Time control

- **10 minutes per player**, no increment (no time added per move).
- No clock runs until White's first move. That move starts Black's clock.
- Each move stops your clock and starts your opponent's.
- The server keeps the official time. Your screen is corrected with every update.

> [!NOTE]
> The time it takes your move to reach the server counts against your clock, so a slow
> connection costs a little time on each move.

## The 60-second rules

These rules only apply when a player **isn't there**. They never limit your thinking time.

| Rule                   | What happens                                                             |
| ---------------------- | ------------------------------------------------------------------------ |
| **First move**         | Once both players are in, White must move within **60 seconds** or loses |
| **Away from the game** | A player who leaves the game page loses after **60 seconds** away        |

"Away" means closing the tab, switching to another tab or app, or losing internet. Coming back
cancels the countdown, but your clock keeps running while you're gone.

## How a game ends

### Wins

| Ending                | How                                              |
| --------------------- | ------------------------------------------------ |
| **Checkmate**         | The king is in check and can't escape            |
| **Resignation**       | A player resigns                                 |
| **Out of time**       | A player's clock reaches 0:00                    |
| **First move missed** | White didn't move within 60 seconds (Black wins) |
| **Left the game**     | A player was away for 60 seconds                 |

### Draws

| Ending                              | How                                                           |
| ----------------------------------- | ------------------------------------------------------------- |
| **Agreement**                       | One player offers a draw and the other accepts                |
| **Stalemate**                       | The player to move has no legal move and isn't in check       |
| **Not enough pieces**               | Neither side can ever checkmate, e.g. king against king       |
| **Threefold repetition**            | The same position happens three times                         |
| **50-move rule**                    | 50 moves each without a capture or a pawn move                |
| **Out of time, no mating material** | A clock runs out, but the opponent couldn't checkmate anyway¹ |

¹ The opponent has only a king, or a king and one bishop or knight.

Automatic draws end the game immediately; you don't need to claim them.

## Draw offers

- Available after the first move.
- If your opponent has already offered a draw, offering one yourself accepts it.
- Any move by either player cancels an open offer.

## Rematch

Either player can offer a rematch within **1 minute** of the end. If accepted, a new game starts
at once with **colours swapped**. The option closes as soon as either player leaves the page.

## Games against the computer

Games against the computer follow the same chess rules and clocks, with these differences:

| Rule                   | Against the computer                                                                                                         |
| ---------------------- | ---------------------------------------------------------------------------------------------------------------------------- |
| **Away from the game** | You lose after **5 minutes** away (not 60 seconds). Your clock keeps running meanwhile.                                      |
| **First move**         | If you have White and don't move within **60 seconds**, the game is **aborted**: no result.                                  |
| **Takebacks**          | Allowed, one per second. The game then doesn't count in your record.                                                         |
| **Hints**              | 3 per game, on your move. Your clock keeps running while the computer finds one. The game then doesn't count in your record. |
| **Draw offers**        | The computer accepts only in an endgame it isn't winning. After it declines, wait 5 moves.                                   |
| **Rematch**            | None: use **Play again**.                                                                                                    |

The computer is never "away", and it never offers a draw itself. If its clock runs out, you win
on time.

### Aborted games

A game is **aborted**, with no winner, when:

- you have White and don't make the opening move within 60 seconds; or
- the computer has a problem and can't move (after one automatic retry).

Aborted games are saved and can be replayed, but they don't count.

### What counts in your record

Games against people and against the computer have **separate records**. A game against the
computer counts only if it finished normally and you used no takebacks or hints. Games with
takebacks or hints are marked **Assisted**.

## Fair play

- Only legal moves are accepted.
- A move that arrives after your time has run out doesn't count.
- There are no takebacks or hints in games against people.
