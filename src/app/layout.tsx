/**
 * The HTML page around the app (Next.js root layout). Everything inside is the client-side app
 * (see [[...slug]]/page.tsx).
 */
import type { Metadata, Viewport } from 'next';
import type { ReactNode } from 'react';
import '../index.css';

export const metadata: Metadata = {
  title: 'QuickChess',
  description: 'The fastest way to start a fair, timed chess game with a friend.',
  // Generated from assets/brand/mark.svg: npm run brand (#69).
  icons: {
    icon: [
      { url: '/favicon.svg', type: 'image/svg+xml' },
      { url: '/icons/icon-192.png', sizes: '192x192', type: 'image/png' },
    ],
    apple: { url: '/apple-touch-icon.png', sizes: '180x180' },
  },
  // The Home Screen app (#68): the manifest, and on iPhone full-screen with the page drawn under
  // the status bar (it pads itself with env(safe-area-inset-*)).
  manifest: '/manifest.webmanifest',
  appleWebApp: { capable: true, title: 'QuickChess', statusBarStyle: 'black-translucent' },
};

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  // Edge-to-edge on phones (the Android app, the Home Screen app): the page draws under the
  // system bars and pads itself with env(safe-area-inset-*) (index.css).
  viewportFit: 'cover',
  themeColor: '#1c1917',
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <body>
        <div id="root">{children}</div>
      </body>
    </html>
  );
}
