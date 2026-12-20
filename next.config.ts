/**
 * Next.js settings (GitHub issue #46).
 *
 * The app is a STATIC EXPORT: `npm run build` writes plain HTML/JS/CSS files to dist/, served by
 * any static host (nginx today, AWS Amplify later) and bundled into the Android app (Capacitor).
 * There is no Next.js server in production, so no server rendering, API routes or middleware;
 * they couldn't read the session cookies anyway, which belong to the API's domain.
 *
 * NEXT_PUBLIC_BACKEND_URL (read at BUILD time, see .env.example): the backend's address in
 * production. VITE_BACKEND_URL is still accepted for one release, so a build machine set up for
 * the old Vite build keeps working; rename it.
 */
import type { NextConfig } from 'next';
import { PHASE_DEVELOPMENT_SERVER, PHASE_PRODUCTION_BUILD } from 'next/constants';

/** Where the backend runs during development (`npm run dev`). */
const DEV_BACKEND = 'http://localhost:3000';

export default function nextConfig(phase: string): NextConfig {
  const isDev = phase === PHASE_DEVELOPMENT_SERVER;
  const backendUrl = (
    process.env.NEXT_PUBLIC_BACKEND_URL ??
    process.env.VITE_BACKEND_URL ??
    ''
  ).trim();
  if (backendUrl && !/^https?:\/\/[^/\s]+(\/[^\s]*)?$/.test(backendUrl)) {
    // Fail the build: a wrong address would only show up as a broken site after deploying.
    throw new Error(`NEXT_PUBLIC_BACKEND_URL must be an http(s) address, got "${backendUrl}"`);
  }
  // Warn only for `next build` (`next typegen` loads this file in the same phase).
  if (!backendUrl && phase === PHASE_PRODUCTION_BUILD && process.argv.includes('build')) {
    console.warn(
      '\n⚠ NEXT_PUBLIC_BACKEND_URL is not set: this build calls /api on its own address, which only ' +
        'works behind a proxy. Set it for production builds (see .env.example).\n',
    );
  }
  if (
    process.env.VITE_BACKEND_URL !== undefined &&
    process.env.NEXT_PUBLIC_BACKEND_URL === undefined
  ) {
    console.warn('\n⚠ VITE_BACKEND_URL is deprecated: rename it to NEXT_PUBLIC_BACKEND_URL.\n');
  }

  return {
    // Development runs the normal Next.js dev server (needed for the /api proxy below).
    ...(!isDev && { output: 'export', distDir: 'dist' }),
    env: { NEXT_PUBLIC_BACKEND_URL: backendUrl },
    images: { unoptimized: true }, // no image server in a static export
    // `next dev` would otherwise add its own sections to AGENTS.md on every start; our AGENTS.md
    // is written by hand (it already says which Next.js version and docs to use).
    agentRules: false,
    experimental: { agentUpgrade: false },
    turbopack: {
      rules: {
        // The documentation pages import the Markdown files in docs/ as text
        // (src/features/docs/model/registry.ts).
        '*.md': { loaders: ['raw-loader'], as: '*.js' },
      },
    },
    // Development only: /api/<path> → http://localhost:3000/<path> (the /api prefix is removed), so
    // the browser talks to one origin. The WebSocket can't be proxied by Next.js: in development it
    // connects straight to ws://localhost:3000 (src/api/backendUrl.ts).
    ...(isDev && {
      async rewrites() {
        return [{ source: '/api/:path*', destination: `${DEV_BACKEND}/:path*` }];
      },
    }),
  };
}
