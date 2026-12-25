/**
 * The vendored engine (#129) is exactly the pinned release: every file's SHA-256 matches
 * engineFiles.ts, nothing else is in the folder, and the licence and source links ship with it.
 */
import { createHash } from 'node:crypto';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  ENGINE_DIR,
  ENGINE_FILES,
  ENGINE_SCRIPT,
  ENGINE_SOURCE,
  ENGINE_VERSION,
} from './engineFiles.ts';

const folder = join(process.cwd(), 'public', ENGINE_DIR);
const sha256 = (name: string) =>
  createHash('sha256')
    .update(readFileSync(join(folder, name)))
    .digest('hex');

describe('the engine files', () => {
  it.each(Object.entries(ENGINE_FILES))('%s has the recorded SHA-256', (name, expected) => {
    expect(sha256(name)).toBe(expected);
  });

  it('the folder holds those files and the README, nothing else', () => {
    expect(readdirSync(folder).sort()).toEqual([...Object.keys(ENGINE_FILES), 'README.txt'].sort());
  });

  it('is the only engine version (an upgrade replaces the folder)', () => {
    expect(readdirSync(join(process.cwd(), 'public/engine'))).toEqual([ENGINE_VERSION]);
  });

  it('the worker script is one of them, with its .wasm next to it', () => {
    const script = ENGINE_SCRIPT.slice(ENGINE_DIR.length);
    expect(ENGINE_FILES).toHaveProperty(script);
    expect(ENGINE_FILES).toHaveProperty(script.replace(/\.js$/, '.wasm'));
  });

  it('the README links the exact source release; the licence is the GPL v3', () => {
    const readme = readFileSync(join(folder, 'README.txt'), 'utf8');
    expect(readme).toContain(ENGINE_SOURCE.release);
    expect(readme).toContain(ENGINE_SOURCE.upstream);
    expect(readFileSync(join(folder, 'COPYING.txt'), 'utf8')).toContain(
      'GNU GENERAL PUBLIC LICENSE',
    );
    expect(readFileSync(join(folder, 'COPYING.txt'), 'utf8')).toContain('Version 3');
  });

  it('THIRD_PARTY_NOTICES.md credits it with the same version and source', () => {
    const notices = readFileSync(join(process.cwd(), 'THIRD_PARTY_NOTICES.md'), 'utf8');
    expect(notices).toContain(`Stockfish.js ${ENGINE_VERSION}`);
    expect(notices).toContain(ENGINE_SOURCE.release);
  });
});
