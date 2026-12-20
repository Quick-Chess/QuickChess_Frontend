'use client';

/**
 * Loads the app in the browser only: it reads window.location, localStorage and the WebSocket at
 * start, so it can't be rendered at build time.
 */
import dynamic from 'next/dynamic';

const ClientRoot = dynamic(() => import('../../ClientRoot.tsx'), { ssr: false });

export function ClientApp() {
  return <ClientRoot />;
}
