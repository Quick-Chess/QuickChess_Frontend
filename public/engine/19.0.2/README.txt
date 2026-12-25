Stockfish.js 19.0.2 (lite, single-threaded) for QuickChess's game analysis
==========================================================================

These files are a chess engine that QuickChess runs on your device, in your browser or in the
QuickChess Android app, to analyse finished games. They are free software under the GNU General
Public License, version 3 (COPYING.txt, next to this file). QuickChess's own code is a separate
program (MIT licence) that talks to the engine through messages; it is not part of the engine.

  stockfish-19-lite-single.js     the engine's loader (runs in a Web Worker)
  stockfish-19-lite-single.wasm   the engine, compiled to WebAssembly
  COPYING.txt                     the GNU General Public License v3

They are copied unchanged from the npm package stockfish@19.0.2 (its bin/ folder).

Source code:
  Stockfish.js 19.0.2 (these exact files, and the build scripts that make them):
    https://github.com/nmrugg/stockfish.js/releases/tag/v19.0.2
    https://github.com/nmrugg/stockfish.js
  Stockfish, the engine it is built from:
    https://github.com/official-stockfish/Stockfish

Credits: Stockfish by T. Romstad, M. Costalba, J. Kiiski, G. Linscott and the Stockfish
developers; Stockfish.js by Nathan Rugg and Chess.com; the lite network by Chris Bao (sscg13).
