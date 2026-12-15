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

## Fair play

- Only legal moves are accepted.
- A move that arrives after your time has run out doesn't count.
- There are no takebacks.
