#!/usr/bin/env node
/**
 * Makes every icon and launch image from assets/brand/mark.svg (GitHub issue #69). One command
 * after changing the mark or the colours:
 *
 *   npm run brand
 *
 * Writes (and overwrites):
 *   public/favicon.svg, public/apple-touch-icon.png (180),
 *   public/icons/icon-{192,512}.png (rounded, "any"), public/icons/maskable-{192,512}.png,
 *   android/app/src/main/res/mipmap-*: ic_launcher, ic_launcher_round, the adaptive icon's
 *     foreground and monochrome layer (Android 13 themed icons),
 *   android/app/src/main/res/drawable*\/splash.png (Android 11 and older; Android 12+ draws the
 *     launch screen from the adaptive icon and the background colour, styles.xml).
 *
 * Colours: the UI kit's tokens (src/index.css): the canvas (stone-900), the accent (amber-500)
 * and ink (stone-100). Keep BACKGROUND in step with capacitor.config.ts, the viewport's
 * themeColor and the web manifest.
 */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

export const BACKGROUND = '#1c1917'; // stone-900, --color-canvas
export const ACCENT = '#f59e0b'; // amber-500, --color-accent
export const INK = '#f5f5f4'; // stone-100, --color-ink

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const res = join(root, 'android/app/src/main/res');

/** The mark's shapes (ring + pawn groups) from the master file. */
function shapes() {
  const svg = readFileSync(join(root, 'assets/brand/mark.svg'), 'utf8');
  const body = /<svg[^>]*>([\s\S]*)<\/svg>/.exec(svg)?.[1];
  if (!body) throw new Error('assets/brand/mark.svg: no <svg> body');
  return body.replace(/<!--[\s\S]*?-->/g, '').trim();
}

/**
 * An SVG of the mark on a background.
 * shape: 'full' (square, edge to edge), 'rounded' (rounded square), 'circle', 'none'.
 * scale: the mark's size (1 = as drawn); mono: every shape in one colour.
 */
function icon({ shape = 'full', scale = 1, mono, size = 1024 } = {}) {
  const ring = mono ?? ACCENT;
  const pawn = mono ?? INK;
  const background = {
    full: `<rect width="1024" height="1024" fill="${BACKGROUND}"/>`,
    rounded: `<rect width="1024" height="1024" rx="224" fill="${BACKGROUND}"/>`,
    circle: `<circle cx="512" cy="512" r="512" fill="${BACKGROUND}"/>`,
    none: '',
  }[shape];
  const offset = 512 * (1 - scale);
  const body = shapes()
    .replace('<g id="ring">', `<g id="ring" color="${ring}">`)
    .replace('<g id="pawn">', `<g id="pawn" fill="${pawn}">`);
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 1024 1024">${background}<g transform="translate(${offset} ${offset}) scale(${scale})">${body}</g></svg>`;
}

async function png(svg, size, file) {
  mkdirSync(dirname(file), { recursive: true });
  await sharp(Buffer.from(svg), { density: 72 * (size / 1024) * 4 })
    .resize(size, size)
    .png({ compressionLevel: 9 })
    .toFile(file);
}

/** A launch image: the background colour with the mark in the middle, 40 % of the short side. */
async function splash(width, height, file) {
  const markSize = Math.round(Math.min(width, height) * 0.4);
  const mark = await sharp(Buffer.from(icon({ shape: 'none', size: markSize })))
    .resize(markSize, markSize)
    .png()
    .toBuffer();
  await sharp({ create: { width, height, channels: 4, background: BACKGROUND } })
    .composite([{ input: mark, gravity: 'center' }])
    .png({ compressionLevel: 9 })
    .toFile(file);
}

const DENSITIES = { mdpi: 1, hdpi: 1.5, xhdpi: 2, xxhdpi: 3, xxxhdpi: 4 };
/** Portrait splash sizes per density (landscape: swapped); the "drawable" fallback is mdpi land. */
const SPLASH = {
  mdpi: [320, 480],
  hdpi: [480, 800],
  xhdpi: [720, 1280],
  xxhdpi: [960, 1600],
  xxxhdpi: [1280, 1920],
};

async function main() {
  // Web and the Home Screen app (#68).
  writeFileSync(join(root, 'public/favicon.svg'), `${icon({ shape: 'rounded' })}\n`);
  await png(icon({ shape: 'full' }), 180, join(root, 'public/apple-touch-icon.png')); // iOS rounds it
  for (const size of [192, 512]) {
    await png(icon({ shape: 'rounded' }), size, join(root, `public/icons/icon-${size}.png`));
    await png(icon({ shape: 'full' }), size, join(root, `public/icons/maskable-${size}.png`));
  }

  // Android: legacy icons (48 dp) and the adaptive icon's layers (108 dp; the launcher masks them
  // to a circle or squircle and shows the middle 72 dp, so the mark is scaled into the safe zone).
  for (const [name, factor] of Object.entries(DENSITIES)) {
    const dir = join(res, `mipmap-${name}`);
    const legacy = Math.round(48 * factor);
    const layer = Math.round(108 * factor);
    await png(icon({ shape: 'rounded', scale: 0.9 }), legacy, join(dir, 'ic_launcher.png'));
    await png(icon({ shape: 'circle', scale: 0.86 }), legacy, join(dir, 'ic_launcher_round.png'));
    await png(icon({ shape: 'none', scale: 0.78 }), layer, join(dir, 'ic_launcher_foreground.png'));
    await png(
      icon({ shape: 'none', scale: 0.78, mono: '#ffffff' }),
      layer,
      join(dir, 'ic_launcher_monochrome.png'),
    );
  }

  for (const [name, [w, h]] of Object.entries(SPLASH)) {
    await splash(w, h, join(res, `drawable-port-${name}`, 'splash.png'));
    await splash(h, w, join(res, `drawable-land-${name}`, 'splash.png'));
  }
  await splash(480, 320, join(res, 'drawable', 'splash.png'));

  console.log('Brand assets written from assets/brand/mark.svg');
}

await main();
