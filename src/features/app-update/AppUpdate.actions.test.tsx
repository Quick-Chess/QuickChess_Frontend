/** The update message's buttons and timers (#76, #116), next to the main flows. */
import { act, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { reportUpgradeRequired, resetUpgradeRequired } from '../../shared/lib/upgradeRequired.ts';
import { makeUpdater } from './testUpdater.ts';

const mocks = vi.hoisted(() => ({
  active: undefined as ((active: boolean) => void) | undefined,
  stopped: 0,
}));
vi.mock('../../shared/lib/platform.ts', () => ({ isNativeApp: () => true }));
vi.mock('../../shared/native/index.ts', () => ({
  onAppActiveChange: (listener: (active: boolean) => void) => {
    mocks.active = listener;
    return () => void mocks.stopped++;
  },
  openExternal: vi.fn(),
}));
vi.mock('./instance.ts', () => ({ updater: undefined }));

const { AppUpdate } = await import('./AppUpdate.tsx');

afterEach(() => {
  vi.useRealTimers();
  resetUpgradeRequired();
  mocks.active = undefined;
  mocks.stopped = 0;
});

describe('AppUpdate actions', () => {
  it('coming back to the app re-checks; going away does nothing; unmount stops listening', async () => {
    const made = makeUpdater({ checkedAt: Date.now() });
    const resumed = vi.spyOn(made.updater, 'resumed');
    const { unmount } = render(<AppUpdate updater={made.updater} />);
    act(() => mocks.active?.(false));
    expect(resumed).not.toHaveBeenCalled();
    act(() => mocks.active?.(true));
    expect(resumed).toHaveBeenCalledOnce();
    unmount();
    expect(mocks.stopped).toBe(1);
  });

  it('a requirement reported before it appeared is still handled', async () => {
    reportUpgradeRequired({ minVersion: '1.0.9' });
    const made = makeUpdater({ latest: '1.0.3', checkedAt: Date.now() });
    render(<AppUpdate updater={made.updater} />);
    expect(await screen.findByRole('alertdialog', { name: 'Update required' })).toBeInTheDocument();
  });

  it('"You have the latest version" closes by itself after a few seconds, or with Close', async () => {
    const made = makeUpdater({ latest: '1.0.3', checkedAt: Date.now() });
    render(<AppUpdate updater={made.updater} />);
    vi.useFakeTimers();
    await act(() => made.updater.check({ byHand: true }));
    expect(screen.getByText(/latest version/i)).toBeInTheDocument();
    act(() => vi.advanceTimersByTime(10_000));
    expect(made.updater.getState().visible).toBe(false);

    vi.useRealTimers();
    await act(() => made.updater.check({ byHand: true }));
    await userEvent.click(screen.getByRole('button', { name: 'Close' }));
    expect(made.updater.getState().visible).toBe(false);
  });

  it('"Later" hides a ready update', async () => {
    const made = makeUpdater();
    render(<AppUpdate updater={made.updater} />);
    await userEvent.click(await screen.findByRole('button', { name: 'Later' }));
    expect(made.updater.getState()).toMatchObject({ visible: false, phase: { kind: 'ready' } });
  });

  it('needs the install permission → "Open settings" opens it', async () => {
    const made = makeUpdater({ allowed: false });
    render(<AppUpdate updater={made.updater} />);
    await userEvent.click(await screen.findByRole('button', { name: 'Install now' }));
    expect(screen.getByText(/Allow QuickChess to install its updates/)).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Open settings' }));
    expect(made.native.openInstallSettings).toHaveBeenCalledOnce();
  });

  it('the installer failed → "Try again" installs again; a download failure → "Retry" checks', async () => {
    const made = makeUpdater();
    render(<AppUpdate updater={made.updater} />);
    made.native.install.mockRejectedValueOnce(new Error('no installer'));
    await userEvent.click(await screen.findByRole('button', { name: 'Install now' }));
    expect(await screen.findByText(/Couldn’t open Android’s installer/)).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Try again' }));
    expect(made.native.install).toHaveBeenCalledTimes(2);

    const failing = makeUpdater({ download: 'space' });
    const { unmount } = render(<AppUpdate updater={failing.updater} />);
    unmount();
    render(<AppUpdate updater={failing.updater} />);
    await act(() => failing.updater.check({ byHand: true }));
    expect(screen.getByText(/Not enough free storage/)).toBeInTheDocument();
    await userEvent.click(screen.getAllByRole('button', { name: 'Retry' })[0]!);
    expect(failing.fetchJson.mock.calls.length).toBeGreaterThanOrEqual(2);
  });

  it('required but nothing newer yet → "Check again" checks by hand', async () => {
    const made = makeUpdater({ latest: '1.0.3', checkedAt: Date.now() });
    render(<AppUpdate updater={made.updater} />);
    act(() => reportUpgradeRequired({ minVersion: '1.0.9' }));
    const button = await screen.findByRole('button', { name: 'Check again' });
    const before = made.fetchJson.mock.calls.length;
    await userEvent.click(button);
    expect(made.fetchJson).toHaveBeenCalledTimes(before + 1);
  });

  it.each([
    ['network', /Check your connection/],
    ['no-release', /Couldn’t find the update/],
  ] as const)('the %s failure message', async (reason, text) => {
    const made = makeUpdater(
      reason === 'network' ? { latest: new Error('offline') } : { latest: '1.0.4' },
    );
    if (reason === 'no-release')
      made.fetchJson.mockResolvedValue({ name: '', tag_name: 'x', assets: [] });
    render(<AppUpdate updater={made.updater} />);
    await act(() => made.updater.check({ byHand: true }));
    expect(screen.getByText(text)).toBeInTheDocument();
  });
});
