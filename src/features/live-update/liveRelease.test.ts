import { describe, expect, it } from 'vitest';
import { parseLiveRelease } from './liveRelease.ts';

const URL =
  'https://github.com/Quick-Chess/QuickChess_Frontend/releases/download/android-live/bundle.zip';
const meta = {
  version: '1767000000-ab12cd3',
  builtAt: 1767000000,
  minNativeLevel: 1,
  checksum: 'c'.repeat(64),
  sessionKey: 'iv:sessionkeyvalue',
};

function release(body: string, assets = [{ name: 'bundle.zip', browser_download_url: URL }]) {
  return { body, assets };
}
const block = (value: unknown) =>
  `Notes for people.\n\n<!-- quickchess-live-update\n${JSON.stringify(value)}\n-->`;

describe('parseLiveRelease', () => {
  it('reads the block and the bundle link', () => {
    expect(parseLiveRelease(release(block(meta)))).toEqual({ ...meta, url: URL });
  });

  it.each([
    ['no block', release('Just notes')],
    ['broken JSON', release('<!-- quickchess-live-update\n{nope\n-->')],
    ['a missing field', release(block({ ...meta, sessionKey: undefined }))],
    ['a level below 1', release(block({ ...meta, minNativeLevel: 0 }))],
    ['an odd version', release(block({ ...meta, version: '../../x y' }))],
    ['no bundle.zip', release(block(meta), [])],
    [
      'a bundle elsewhere',
      release(block(meta), [
        { name: 'bundle.zip', browser_download_url: 'https://evil.example/b.zip' },
      ]),
    ],
    ['not a release', { message: 'Not Found' }],
    ['nothing', null],
  ])('ignores a release with %s', (_, json) => {
    expect(parseLiveRelease(json)).toBeUndefined();
  });
});
