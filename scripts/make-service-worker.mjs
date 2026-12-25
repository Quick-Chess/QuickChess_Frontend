#!/usr/bin/env node
/**
 * Writes dist/sw.js after `next build` (GitHub issue #68): the service worker template
 * (scripts/pwa/sw.template.js) with this build's files to cache and a build id made from their
 * content, so every deploy that changes them is a new service worker ("Update available").
 *
 * Cached at install: index.html and the scripts and styles it loads (the app shell), the offline
 * page, the manifest and the icons. Other /_next/static files (pages loaded later, e.g. the docs'
 * diagrams) are cached the first time they're used.
 */
import { createHash } from 'node:crypto';
import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const dist = join(root, 'dist');

export function shellFiles(indexHtml) {
  const found = new Set();
  for (const match of indexHtml.matchAll(/<script[^>]*\ssrc="(\/_next\/static\/[^"]+)"/g))
    found.add(match[1]);
  for (const match of indexHtml.matchAll(/<link[^>]*\shref="(\/_next\/static\/[^"]+\.css)"/g))
    found.add(match[1]);
  return [...found].sort();
}

/**
 * The analysis engine's version (#129): the one folder in public/engine/ (copied to dist/engine/).
 * Its files are cached on first use, not at install, in a cache named after it.
 */
export function engineVersion(folders) {
  if (folders.length > 1) {
    throw new Error(`One engine version at a time in public/engine/, found: ${folders.join(', ')}`);
  }
  return folders[0] ?? 'none';
}

const FIXED = [
  '/index.html',
  '/offline.html',
  '/manifest.webmanifest',
  '/favicon.svg',
  '/apple-touch-icon.png',
  '/icons/icon-192.png',
  '/icons/icon-512.png',
];

function main() {
  const index = join(dist, 'index.html');
  if (!existsSync(index)) throw new Error('dist/index.html is missing: run `next build` first');
  const files = [...FIXED, ...shellFiles(readFileSync(index, 'utf8'))];
  const hash = createHash('sha256');
  for (const file of files) {
    const path = join(dist, file);
    if (!existsSync(path))
      throw new Error(`dist${file} is missing (listed for the service worker)`);
    hash.update(file).update(readFileSync(path));
  }
  const engineDir = join(dist, 'engine');
  const engine = engineVersion(existsSync(engineDir) ? readdirSync(engineDir) : []);
  hash.update(engine);
  const build = hash.digest('hex').slice(0, 16);
  const template = readFileSync(join(root, 'scripts/pwa/sw.template.js'), 'utf8');
  writeFileSync(
    join(dist, 'sw.js'),
    template
      .replace('__BUILD__', build)
      .replace('__PRECACHE__', JSON.stringify(files, null, 2))
      .replace('__ENGINE__', engine),
  );
  console.log(`Service worker ${build}: ${files.length} files cached at install; engine ${engine}`);
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) main();
