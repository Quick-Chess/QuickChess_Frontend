# Bot avatars: the computer opponents' faces

The faces of the computer opponents (GitHub issue #127; the characters themselves are backend
Quick-Chess/QuickChess_Backend#141).

## Where they are

- **Artwork:** `src/entities/game/ui/botAvatarArt.tsx`. Each face is a few SVG shapes on a
  64 × 64 grid, written by hand in that file. There are no image files and nothing is downloaded.
- **Drawing:** `src/entities/game/ui/BotAvatar.tsx` (`<BotAvatar avatarKey size label? />`). The
  same vector is used at every size: 24 px in lists, 32 px in the game, 56 px in the picker,
  64 px on the result panel, and 160 px in the picker's About sheet.
- **Choice:** by the character's `avatarKey` from `GET /bots`, or a saved game's `characterId`
  (the backend uses the same string for both). An unknown key, or a game without a character,
  gets the neutral face (a computer chip). So a character the backend adds later shows up, with
  the neutral face, until its artwork is drawn here.

| Key       | Character                | What it shows                                      |
| --------- | ------------------------ | -------------------------------------------------- |
| `pip`     | Pip, level 1             | A seedling with big eyes                           |
| `bramble` | Bramble, level 2         | A calm hedgehog, eyes half closed                  |
| `juno`    | Juno, level 3            | A fox with a wink                                  |
| `ferris`  | Ferris, level 4          | An owl with big round eyes                         |
| `vera`    | Vera, level 5            | Flame hair and a determined look                   |
| `atlas`   | Atlas, level 6           | A stone block with a steady gaze                   |
| `orion`   | Orion, level 7           | A night-sky face with a star and a three-star belt |
| `zenith`  | Zenith, level 8          | A mountain peak with glowing eyes                  |
| `custom`  | Custom (exact Elo)       | Two sliders                                        |
| (other)   | unknown, or no character | A computer chip                                    |

## Style rules (for new faces)

- A round badge with its own background colour, filling the whole badge, plus a thin light ring.
  This keeps it readable on light and dark pages.
- Bold, simple shapes and dark features (`#1c1917`). No text, no thin lines, no detail that
  disappears at 24 px.
- Each face gets a background colour different from its neighbours in the picker.
- Check every size before merging. `BotAvatar.test.tsx` checks the keys and sizes in code; the
  pull request shows the screenshots.

## Rights

The artwork is **original**. It was drawn for QuickChess in December 2026 as part of #127, by
the project, in the source file above. It doesn't trace, copy or adapt any existing artwork, and
it shows no real people and no other product's characters, mascots or logos. It is part of this
repository and is under its licence ([LICENSE](../../LICENSE), MIT), like the code. No third-party assets, fonts or icon sets are used.

When a face is commissioned instead, record here: who made it, the date, and the written
agreement that gives QuickChess full rights (use, change, publish in the apps). Keep the source
files in the repository.
