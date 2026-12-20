import { act, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { reportUpgradeRequired, resetUpgradeRequired } from '../../shared/lib/upgradeRequired.ts';
import { makeUpdater } from './testUpdater.ts';

const mocks = vi.hoisted(() => ({ native: true, openExternal: vi.fn() }));
vi.mock('../../shared/lib/platform.ts', () => ({ isNativeApp: () => mocks.native }));
vi.mock('../../shared/native/index.ts', () => ({
  onAppActiveChange: () => () => {},
  openExternal: mocks.openExternal,
}));
vi.mock('./instance.ts', () => ({ updater: undefined }));

const { AppUpdate } = await import('./AppUpdate.tsx');

afterEach(() => {
  mocks.native = true;
  resetUpgradeRequired();
});

describe('AppUpdate (#76)', () => {
  it('nothing on the website', () => {
    mocks.native = false;
    const { updater, fetchJson } = makeUpdater();
    const { container } = render(<AppUpdate updater={updater} />);
    expect(container).toBeEmptyDOMElement();
    expect(fetchJson).not.toHaveBeenCalled();
  });

  it('a newer release: "Update ready" → Install now opens the installer', async () => {
    const { updater, native } = makeUpdater();
    render(<AppUpdate updater={updater} />);

    expect(await screen.findByText(/Update ready · version 1.0.4/)).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Install now' }));
    expect(native.install).toHaveBeenCalledOnce();
  });

  it('a damaged download (checked by hand) says so, with Retry', async () => {
    const { updater } = makeUpdater({ download: 'checksum', latest: '1.0.4' });
    render(<AppUpdate updater={updater} />);
    await act(() => updater.check({ byHand: true }));
    expect(screen.getByText(/The download was damaged/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Retry' })).toBeInTheDocument();
  });

  it('426 from the server → the blocking "Update required" screen, no Later', async () => {
    const { updater } = makeUpdater({ latest: '1.0.3', checkedAt: Date.now() });
    render(<AppUpdate updater={updater} />);

    act(() => reportUpgradeRequired({ minVersion: '1.0.9' }));

    const dialog = await screen.findByRole('alertdialog', { name: 'Update required' });
    expect(dialog).toHaveTextContent('Update to version 1.0.9 or newer');
    expect(await screen.findByText(/No newer version has been published yet/)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Later|Close/ })).not.toBeInTheDocument();

    await userEvent.click(screen.getByRole('button', { name: 'Download the app in the browser' }));
    expect(mocks.openExternal).toHaveBeenCalledWith(
      expect.stringContaining('/releases/latest/download/quickchess.apk'),
    );
  });
});
