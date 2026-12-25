# Third-party notices

QuickChess's own code is under the [MIT licence](LICENSE). The app also ships the following
program, which keeps its own licence.

## Stockfish.js 19.0.2 (lite, single-threaded)

- **What:** the [Stockfish](https://stockfishchess.org) chess engine compiled to WebAssembly by
  [Stockfish.js](https://github.com/nmrugg/stockfish.js) (Nathan Rugg and Chess.com). The app runs
  it on the player's device, in a Web Worker, to analyse finished games (GitHub issues #129, #130).
- **Files:** [`public/engine/19.0.2/`](public/engine/19.0.2/): `stockfish-19-lite-single.js`,
  `stockfish-19-lite-single.wasm`, unchanged from the npm package `stockfish@19.0.2`; served at
  `/engine/19.0.2/` and bundled into the Android app.
- **Licence:** GNU General Public License v3
  ([`public/engine/19.0.2/COPYING.txt`](public/engine/19.0.2/COPYING.txt), shipped with the files).
- **Source:** the exact release,
  [github.com/nmrugg/stockfish.js/releases/tag/v19.0.2](https://github.com/nmrugg/stockfish.js/releases/tag/v19.0.2);
  Stockfish itself, [github.com/official-stockfish/Stockfish](https://github.com/official-stockfish/Stockfish).
- **How it is used:** as a separate program. The app starts it in a Web Worker and exchanges UCI
  text messages with it; QuickChess's code isn't compiled or linked into it, and the files aren't
  modified. (DECISIONS.md Step F62.)
- **Copyright:** Stockfish: T. Romstad, M. Costalba, J. Kiiski, G. Linscott and the Stockfish
  developers. Stockfish.js: © 2026 Chess.com, LLC. Lite network: Chris Bao (sscg13).

The computer opponent in Play vs computer is also Stockfish, but it runs on QuickChess's server
(QuickChess_Backend) and isn't shipped with this app.
