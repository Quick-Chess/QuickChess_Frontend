/**
 * The pinned engine build (GitHub issue #129): Stockfish.js 19.0.2 by Nathan Rugg and Chess.com,
 * "lite single-threaded" (a small network; no SharedArrayBuffer, so no cross-origin isolation
 * headers on Amplify or in the Android app). Copied unchanged from the npm package
 * `stockfish@19.0.2` (`bin/`) into `public/engine/19.0.2/`, next to its licence (COPYING.txt)
 * and a README with the source links.
 *
 * Upgrading: put the new files in `public/engine/<version>/`, change VERSION and the checksums
 * here (engineFiles.test.ts compares them with the files), and delete the old folder; the
 * service worker then drops the old version's cache. Details: docs/dev/device-engine.md.
 */
export const ENGINE_VERSION = '19.0.2';
export const ENGINE_DIR = `/engine/${ENGINE_VERSION}/`;
export const ENGINE_SCRIPT = `${ENGINE_DIR}stockfish-19-lite-single.js`;

/** SHA-256 of every file in ENGINE_DIR. */
export const ENGINE_FILES: Record<string, string> = {
  'stockfish-19-lite-single.js': '2ecba87750dc4dbd47085c1975610980f0cedba87ebab2e47a91f43ba5c3404c',
  'stockfish-19-lite-single.wasm':
    'ee4f115bdb2d32cadf96cada104a05b5ec257d7ad6f57582190b49bc71f096de',
  'COPYING.txt': '0b383d5a63da644f628d99c33976ea6487ed89aaa59f0b3257992deac1171e6b',
};

/** The exact source of the files we ship (GPLv3: the source must be available to players). */
export const ENGINE_SOURCE = {
  release: 'https://github.com/nmrugg/stockfish.js/releases/tag/v19.0.2',
  upstream: 'https://github.com/official-stockfish/Stockfish',
} as const;
