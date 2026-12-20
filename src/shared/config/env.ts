/**
 * Build-time settings (GitHub issue #46). Next.js writes NEXT_PUBLIC_* values into the built
 * files, so they are fixed when `npm run build` runs, not when the site is served.
 * next.config.ts also checks the value, so a wrong one fails the build instead of the site.
 */
import { z } from 'zod';

const backendUrlSchema = z.union([
  z.literal(''),
  z.url({ protocol: /^https?$/, error: 'Must be an http(s) address' }),
]);

/**
 * The backend's address without a trailing slash, or undefined (development: the dev server
 * proxies /api to the backend on this machine).
 */
export function parseBackendUrl(raw: string | undefined): string | undefined {
  const value = (raw ?? '').trim().replace(/\/+$/, '');
  const parsed = backendUrlSchema.safeParse(value);
  if (!parsed.success) {
    throw new Error(`NEXT_PUBLIC_BACKEND_URL: ${parsed.error.issues[0]?.message} ("${value}")`);
  }
  return parsed.data || undefined;
}

export const env = {
  // Written out in full so Next.js can replace it with the value at build time.
  backendUrl: parseBackendUrl(process.env.NEXT_PUBLIC_BACKEND_URL),
};
