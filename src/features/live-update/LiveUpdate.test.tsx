import { render } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

const platform = vi.hoisted(() => ({ native: true }));
const native = vi.hoisted(() => ({
  notifyAppReady: vi.fn(async () => {}),
  onBundleRolledBack: vi.fn((_listener: (version: string) => void) => () => {}),
  activeListener: undefined as ((active: boolean) => void) | undefined,
}));

vi.mock('../../shared/lib/platform.ts', () => ({ isNativeApp: () => platform.native }));
vi.mock('../../shared/native/liveUpdater.ts', () => ({
  notifyAppReady: native.notifyAppReady,
  onBundleRolledBack: native.onBundleRolledBack,
}));
vi.mock('../../shared/native/index.ts', () => ({
  onAppActiveChange: (listener: (active: boolean) => void) => {
    native.activeListener = listener;
    return () => {};
  },
}));
vi.mock('./instance.ts', () => ({ liveUpdater: {} }));

const { LiveUpdate } = await import('./LiveUpdate.tsx');
import type { LiveUpdater } from './liveUpdater.ts';

function fakeUpdater() {
  return { check: vi.fn(async () => 'none'), rolledBack: vi.fn() } as unknown as LiveUpdater & {
    check: ReturnType<typeof vi.fn>;
    rolledBack: ReturnType<typeof vi.fn>;
  };
}

describe('LiveUpdate', () => {
  afterEach(() => {
    vi.clearAllMocks();
    platform.native = true;
  });

  it('confirms the start, then checks now and whenever the app comes back', () => {
    const updater = fakeUpdater();
    render(<LiveUpdate liveUpdater={updater} />);
    expect(native.notifyAppReady).toHaveBeenCalledOnce();
    expect(updater.check).toHaveBeenCalledTimes(1);
    native.activeListener?.(false);
    expect(updater.check).toHaveBeenCalledTimes(1);
    native.activeListener?.(true);
    expect(updater.check).toHaveBeenCalledTimes(2);
  });

  it('remembers bundles that were rolled back', () => {
    const updater = fakeUpdater();
    render(<LiveUpdate liveUpdater={updater} />);
    const listener = native.onBundleRolledBack.mock.calls[0]?.[0];
    listener?.('1767000000-ab12cd3');
    expect(updater.rolledBack).toHaveBeenCalledWith('1767000000-ab12cd3');
  });

  it('does nothing on the website', () => {
    platform.native = false;
    const updater = fakeUpdater();
    const { container } = render(<LiveUpdate liveUpdater={updater} />);
    expect(container).toBeEmptyDOMElement();
    expect(native.notifyAppReady).not.toHaveBeenCalled();
    expect(updater.check).not.toHaveBeenCalled();
  });
});
