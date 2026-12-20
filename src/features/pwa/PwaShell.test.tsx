import { act, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router';
import { afterEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({ native: false, ios: false, standalone: false }));
vi.mock('../../shared/lib/platform.ts', () => ({
  isNativeApp: () => mocks.native,
  isIosBrowser: () => mocks.ios,
  isStandalonePwa: () => mocks.standalone,
}));

const { PwaShell, IOS_BANNER_EVERY_MS } = await import('./PwaShell.tsx');
const sw = await import('./serviceWorker.ts');

function show(path = '/lobby') {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <PwaShell />
    </MemoryRouter>,
  );
}

/** Pretends the browser found a new build waiting. */
async function newBuildWaiting() {
  const postMessage = vi.fn();
  const listeners: Record<string, () => void> = {};
  const registration = {
    waiting: { postMessage },
    addEventListener: vi.fn(),
    update: vi.fn(async () => {}),
  };
  vi.stubGlobal('navigator', {
    ...navigator,
    serviceWorker: {
      register: vi.fn(async () => registration),
      controller: {},
      addEventListener: (type: string, listener: () => void) => (listeners[type] = listener),
    },
  });
  vi.stubEnv('NODE_ENV', 'production');
  await act(() => sw.registerServiceWorker());
  return { postMessage, listeners };
}

afterEach(() => {
  Object.assign(mocks, { native: false, ios: false, standalone: false });
  sw.resetServiceWorkerState();
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
  localStorage.clear();
});

describe('Update available (#68)', () => {
  it('a new build: "Reload" lets it take over', async () => {
    show();
    const { postMessage } = await newBuildWaiting();
    await userEvent.click(await screen.findByRole('button', { name: 'Reload' }));
    expect(postMessage).toHaveBeenCalledWith('SKIP_WAITING');
  });

  it('never on a game page', async () => {
    show('/game/AbCd2345');
    await newBuildWaiting();
    expect(screen.queryByRole('button', { name: 'Reload' })).not.toBeInTheDocument();
  });

  it('not registered in the Android app or in development', () => {
    mocks.native = true;
    expect(sw.canUseServiceWorker()).toBe(false);
    mocks.native = false;
    vi.stubEnv('NODE_ENV', 'development');
    expect(sw.canUseServiceWorker()).toBe(false);
  });
});

describe('iPhone install banner (#68)', () => {
  it('iPhone Safari: shows the steps; "Not now" hides it for a week', async () => {
    mocks.ios = true;
    const first = show();
    expect(screen.getByRole('complementary', { name: /Home Screen/ })).toHaveTextContent(
      'Add to Home Screen',
    );
    await userEvent.click(screen.getByRole('button', { name: 'Not now' }));
    first.unmount();

    const second = show();
    expect(screen.queryByRole('complementary')).not.toBeInTheDocument();
    second.unmount();

    const shownAt = Number(localStorage.getItem('quickchess.iosInstallShownAt'));
    localStorage.setItem('quickchess.iosInstallShownAt', String(shownAt - IOS_BANNER_EVERY_MS));
    show();
    expect(screen.getByRole('complementary', { name: /Home Screen/ })).toBeInTheDocument();
  });

  it.each([
    ['already installed', { ios: true, standalone: true }],
    ['not an iPhone', {}],
    ['inside the Android app', { native: true }],
  ])('%s: no banner', (_case, platform) => {
    Object.assign(mocks, platform);
    show();
    expect(screen.queryByRole('complementary')).not.toBeInTheDocument();
  });
});
