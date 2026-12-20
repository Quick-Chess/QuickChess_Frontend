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
  icons: { icon: '/favicon.svg' },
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
