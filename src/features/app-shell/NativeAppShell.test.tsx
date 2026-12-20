/**
 * The Android app shell with Capacitor replaced by fakes: the back button, the exit hint, the
 * launch screen and external links.
 */
import { act, render, screen } from '@testing-library/react';
import { useState } from 'react';
import { createMemoryRouter, RouterProvider, useLocation } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AlertDialog } from '../../shared/ui/index.ts';
import { NativeAppShell } from './NativeAppShell.tsx';

const native = vi.hoisted(() => ({
  isNative: true,
  back: undefined as ((event: { canGoBack: boolean }) => void) | undefined,
  exitApp: vi.fn(async () => {}),
  hideSplashScreen: vi.fn(async () => {}),
  openExternal: vi.fn(async (_url: string) => {}),
}));

vi.mock('../../shared/lib/platform.ts', () => ({ isNativeApp: () => native.isNative }));
vi.mock('../../shared/native/app.ts', () => ({
  onBackButton: (handler: (event: { canGoBack: boolean }) => void) => {
    native.back = handler;
    return () => {
      native.back = undefined;
    };
  },
  exitApp: native.exitApp,
  hideSplashScreen: native.hideSplashScreen,
  openExternal: native.openExternal,
  onAppActiveChange: () => () => {},
}));

function Where() {
  return <p data-testid="path">{useLocation().pathname}</p>;
}

function Page() {
  const [open, setOpen] = useState(true);
  return (
    <>
      <Where />
      <a href="https://github.com/Quick-Chess">GitHub</a>
      <a href="/docs">Docs</a>
      <AlertDialog
        open={open}
        title="Resign this game?"
        cancelLabel="No"
        confirmLabel="Yes, resign"
        onClose={() => setOpen(false)}
        onConfirm={() => {}}
      />
    </>
  );
}

function renderShell(entries: string[], page = <Where />) {
  const router = createMemoryRouter(
    [
      {
        path: '*',
        element: (
          <>
            <NativeAppShell />
            {page}
          </>
        ),
      },
    ],
    { initialEntries: entries, initialIndex: entries.length - 1 },
  );
  render(<RouterProvider router={router} />);
}

const pressBack = (canGoBack = true) =>
  act(() => {
    native.back!({ canGoBack });
  });

beforeEach(() => {
  native.isNative = true;
  vi.clearAllMocks();
});

afterEach(() => {
  vi.useRealTimers();
});

describe('NativeAppShell', () => {
  it('hides the launch screen once mounted', () => {
    renderShell(['/lobby']);
    expect(native.hideSplashScreen).toHaveBeenCalledOnce();
  });

  it('back on an inner screen goes back through the history', () => {
    renderShell(['/lobby', '/past-games']);
    pressBack();
    expect(screen.getByTestId('path')).toHaveTextContent('/lobby');
  });

  it('back without history (opened on a game link) goes to the start screen', () => {
    renderShell(['/past-games/AbCd2345']);
    pressBack(false);
    expect(screen.getByTestId('path')).toHaveTextContent('/');
  });

  it('back on the lobby: hint first, exit on a second press within 2 s', () => {
    vi.useFakeTimers();
    renderShell(['/lobby']);

    pressBack();
    expect(screen.getByRole('status')).toHaveTextContent('Press back again to exit');
    expect(native.exitApp).not.toHaveBeenCalled();

    pressBack();
    expect(native.exitApp).toHaveBeenCalledOnce();
  });

  it('the hint goes away after 2 s, and then a press only shows it again', () => {
    vi.useFakeTimers();
    renderShell(['/lobby']);
    pressBack();
    act(() => {
      vi.advanceTimersByTime(2000);
    });
    expect(screen.queryByRole('status')).toBeNull();

    pressBack();
    expect(native.exitApp).not.toHaveBeenCalled();
    expect(screen.getByRole('status')).toBeInTheDocument();
  });

  it('back with a dialog open closes the dialog and stays on the screen', () => {
    renderShell(['/lobby', '/game/AbCd2345'], <Page />);
    expect(screen.getByRole('alertdialog')).toBeInTheDocument();

    pressBack();

    expect(screen.queryByRole('alertdialog')).toBeNull();
    expect(screen.getByTestId('path')).toHaveTextContent('/game/AbCd2345');
  });

  it('links to other sites open in the browser; in-app links stay in the app', () => {
    renderShell(['/lobby'], <Page />);
    act(() => {
      screen.getByRole('link', { name: 'GitHub' }).click();
    });
    expect(native.openExternal).toHaveBeenCalledWith('https://github.com/Quick-Chess');
    expect(screen.getByTestId('path')).toHaveTextContent('/lobby');

    native.openExternal.mockClear();
    act(() => {
      screen.getByRole('link', { name: 'Docs' }).click();
    });
    expect(native.openExternal).not.toHaveBeenCalled();
  });

  it('on the website: nothing is registered and nothing is shown', () => {
    native.isNative = false;
    renderShell(['/lobby']);
    expect(native.back).toBeUndefined();
    expect(native.hideSplashScreen).not.toHaveBeenCalled();
  });
});
