import { render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { AppVersion } from './AppVersion.tsx';

const mocks = vi.hoisted(() => ({ native: false, version: '1.0.57' }));
vi.mock('../../shared/lib/platform.ts', () => ({ isNativeApp: () => mocks.native }));
vi.mock('../../shared/native/index.ts', () => ({
  getAppVersion: async () => (mocks.native ? mocks.version : undefined),
}));

afterEach(() => {
  mocks.native = false;
});

describe('AppVersion (#75)', () => {
  it('in the Android app: shows the native version', async () => {
    mocks.native = true;
    render(<AppVersion />);
    expect(await screen.findByTitle('App version')).toHaveTextContent('v1.0.57');
  });

  it('on the website: nothing', () => {
    const { container } = render(<AppVersion />);
    expect(container).toBeEmptyDOMElement();
  });
});
