# The engine on the device (GitHub issue #129)

Post-game analysis (#130) runs **Stockfish on the player's device**: free, unlimited, and no load
on the game server. Games themselves and hints stay on the server; the app never runs this engine
during a game it is playing.

## The build

- **Stockfish.js 19.0.2, lite single-threaded** (`stockfish-19-lite-single.js` + `.wasm`, about
  1.9 MB), copied unchanged from the npm package `stockfish@19.0.2` (`bin/`) into
  `public/engine/19.0.2/`, with its licence (`COPYING.txt`) and a README naming the source.
  It isn't a dependency in `package.json`: the package is 205 MB of builds, and we ship two files.
- **Single-threaded** needs no `SharedArrayBuffer`, so no `Cross-Origin-Opener-Policy` /
  `Cross-Origin-Embedder-Policy` headers on Amplify or in the Android app. A multi-threaded build
  is a later option, behind a check for `crossOriginIsolated`.
- **Lite:** a small network, weaker than full Stockfish but far stronger than any player, and 50
  times smaller (the full build is 94 MB).
- The files are stored byte for byte (`.gitattributes`: `-text`), skipped by Prettier and oxlint,
  and `engineFiles.test.ts` checks each one's SHA-256 against `engineFiles.ts`.

## How it runs

`loadDeviceEngine()` (from `features/analysis`) checks for Workers and WebAssembly, imports
`StockfishEngine` dynamically (its own chunk: the main bundle doesn't change), starts
`new Worker('/engine/19.0.2/stockfish-19-lite-single.js')` and waits for `uciok` and `readyok`.
The worker finds its `.wasm` next to its script.

`DeviceEngine.analyse(fen, { depth, movetimeMs, multiPv, onUpdate, signal })`:

- **One search at a time.** Further calls wait in a queue. A cancelled search gets `stop`, and the
  next one is sent only after the engine's `bestmove` for it, so a late line is never counted for
  the next position.
- **Evaluations are from White's side** (`evalCp`, or `mate` in moves: positive = White mates).
  The engine answers from the side to move; `uci.ts` turns Black's around.
- **Only FENs chess.js accepts** are sent, one line each (the same rule as the server's).
- **Watchdog:** no answer for 15 s during a search (plus its `movetimeMs`), or no `bestmove` 3 s
  after `stop`: the worker is ended, a new one started, and the search runs again, once. Still
  silent: `EngineUnavailableError`.

`useDeviceEngine()` is what a screen uses: it loads the engine on mount and disposes it on
unmount (leaving the screen cancels everything), stops the running search while the page is
hidden or the battery is low and not charging (`paused`), and gives the device's budget.

## Analysing a game (#130)

`useGameAnalysis` sends every position of a game, one at a time, at `QUICK_BUDGET` (depth 14 or
0.3 s), `LIGHT_BUDGET` on a weak device (depth 10 or 0.15 s), or `DEEP_BUDGET` for "Re-analyse
deeper" (depth 18 or 1 s). The first 10 positions ask for 3 lines (for "Book"); the rest for 1.
Finished positions (mate, stalemate) are worked out with chess.js. The results are stored in
IndexedDB (`quickchess-analysis`) by game id, engine version and budget. The formulas and the
thresholds: `lib/evaluation.ts` and `lib/review.ts`.

## Device budget

| Device                                                   | Depth | Time per position | Lines |
| -------------------------------------------------------- | ----: | ----------------: | ----: |
| Normal                                                   |    18 |             1.0 s |     3 |
| Weak: ≤ 4 cores, ≤ 2 GB, or an Android phone with ≤ 4 GB |    12 |             0.4 s |     1 |

No browser reports the system's battery saver. The Battery Status API (Chrome, the Android app's
WebView) is the closest signal: not charging and at 20 % or less pauses analysis. Safari and
Firefox don't have it, so there it never pauses for the battery.

## When it can't run

No WebAssembly or Workers, a missing file, or a start-up that fails or hangs:
`EngineUnavailableError`. The screen shows "Analysis isn't available on this device."
(`AnalysisUnavailable`), and the reason is logged once per page load. Nothing crashes.

## Offline

- **Website and Home Screen app:** the service worker caches `/engine/<version>/` files on first
  use (cache first) in `qc-engine-<version>`, a cache that survives new builds. A build with
  another engine version deletes the old cache. `make-service-worker.mjs` reads the version from
  the one folder in `dist/engine/` (two folders fail the build).
- **Android app:** the files are in the APK (and in live updates, #77), served from the device.

## Licence

Stockfish and Stockfish.js are GPLv3, and here we **distribute** them to players. What we do:

- ship `COPYING.txt` next to the files, and a README linking the exact source release
  ([v19.0.2](https://github.com/nmrugg/stockfish.js/releases/tag/v19.0.2)) and Stockfish's source;
- credit it in [THIRD_PARTY_NOTICES.md](../../THIRD_PARTY_NOTICES.md), the README and the user
  guide's Credits (shown at `/docs/user-guide#credits`);
- keep it a **separate program**: it runs in a Web Worker and the app talks to it with UCI text
  messages; our code isn't compiled or linked into it, and its files aren't modified.

The maintainers confirmed this approach on 25 Dec 2026 (DECISIONS.md Step F62).

## Upgrading the engine

1. Download the new release's lite single-threaded files (npm `stockfish@<version>`, `bin/`, or
   the GitHub release) and its licence.
2. Put them in `public/engine/<version>/` with a README like the current one; delete the old folder.
3. In `src/features/analysis/engine/engineFiles.ts`: the version, the script name, the SHA-256 of
   each file (`sha256sum`), and the source links. Update THIRD_PARTY_NOTICES.md and the user guide.
4. `npm test` (the checksums, the notices), then check the manual list below.

## Manual checks

Chrome, Safari and Firefox (desktop and phone), the Home Screen app offline (open analysis once
online, then offline), and the Android app on a low-end phone.
