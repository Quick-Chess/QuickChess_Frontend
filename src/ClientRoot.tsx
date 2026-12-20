import { StrictMode } from 'react';
import { createBrowserRouter, RouterProvider } from 'react-router';
import App from './App.tsx';
import { AppProviders } from './app/providers.tsx';
import { SessionProvider } from './session/SessionProvider.tsx';

// A "data router" (not <BrowserRouter>) so pages can block leaving (useBlocker): the game page
// asks before leaving a game nobody has joined yet. All routes stay in App's <Routes>.
// Created once, in the browser (this module is only loaded client-side, see app/[[...slug]]).
const router = createBrowserRouter([
  {
    path: '*',
    element: (
      <SessionProvider>
        <App />
      </SessionProvider>
    ),
  },
]);

/** The whole client-side app: providers, router, session and screens. */
export default function ClientRoot() {
  return (
    <StrictMode>
      <AppProviders>
        <RouterProvider router={router} />
      </AppProviders>
    </StrictMode>
  );
}
