/**
 * Makes the live update signing key pair (GitHub issue #77), once, by a maintainer, on their own
 * computer: never in CI, never committed. Steps: docs/dev/android-release.md, "Live updates".
 *
 *   node scripts/make-live-update-key.mjs <folder outside the repository>
 *
 * Writes live-update-private.pem (→ the LIVE_UPDATE_PRIVATE_KEY secret) and
 * live-update-public.pem (→ the LIVE_UPDATE_PUBLIC_KEY variable): 4096-bit RSA, PKCS#1 PEM, the
 * format @capgo/capacitor-updater and its CLI read. Refuses to overwrite an existing key.
 */
import { generateKeyPairSync } from 'node:crypto';
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { join, relative, resolve } from 'node:path';

const folder = process.argv[2];
if (!folder) {
  console.error('Usage: node scripts/make-live-update-key.mjs <folder outside the repository>');
  process.exit(1);
}
const target = resolve(folder);
const repo = resolve(import.meta.dirname, '..');
if (!relative(repo, target).startsWith('..')) {
  console.error('Choose a folder outside the repository, so the private key is never committed.');
  process.exit(1);
}
const privatePath = join(target, 'live-update-private.pem');
const publicPath = join(target, 'live-update-public.pem');
if (existsSync(privatePath) || existsSync(publicPath)) {
  console.error(`A key already exists in ${target}: not overwritten.`);
  process.exit(1);
}

const { privateKey, publicKey } = generateKeyPairSync('rsa', {
  modulusLength: 4096,
  publicKeyEncoding: { type: 'pkcs1', format: 'pem' },
  privateKeyEncoding: { type: 'pkcs1', format: 'pem' },
});
mkdirSync(target, { recursive: true });
writeFileSync(privatePath, privateKey, { mode: 0o600 });
writeFileSync(publicPath, publicKey);
console.log(`Private key: ${privatePath}  → secret LIVE_UPDATE_PRIVATE_KEY (back it up)`);
console.log(`Public key:  ${publicPath}  → variable LIVE_UPDATE_PUBLIC_KEY`);
