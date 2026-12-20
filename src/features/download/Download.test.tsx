import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router';
import { afterEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({ native: false, android: false, ios: false }));
vi.mock('../../shared/lib/platform.ts', () => ({
  isNativeApp: () => mocks.native,
  isAndroidBrowser: () => mocks.android,
  isIosBrowser: () => mocks.ios,
}));

const { DownloadPage } = await import('./DownloadPage.tsx');
const { formatSize } = await import('./formatSize.ts');
const { GetTheAppBanner, GetTheAppLink } = await import('./GetTheApp.tsx');

const SHA = 'f012657c1eb34c2c9a467f10ac3a7965242ec9b4af9a1db17ccf555270e91308';
const APK =
  'https://github.com/Quick-Chess/QuickChess_Frontend/releases/latest/download/quickchess.apk';

function stubGitHub(answer: 'ok' | 'down') {
  vi.stubGlobal(
    'fetch',
    vi.fn(async () =>
      answer === 'down'
        ? new Response('', { status: 503 })
        : Response.json({
            name: 'QuickChess for Android 1.0.4',
            tag_name: 'android-v1.0.4',
            assets: [
              {
                name: 'quickchess.apk',
                size: 3_250_000,
                digest: `sha256:${SHA}`,
                browser_download_url:
                  'https://github.com/Quick-Chess/QuickChess_Frontend/releases/download/android-v1.0.4/quickchess.apk',
              },
            ],
          }),
    ),
  );
}

function renderIn(node: React.ReactNode) {
  return render(<MemoryRouter>{node}</MemoryRouter>);
}

afterEach(() => {
  Object.assign(mocks, { native: false, android: false, ios: false });
  localStorage.clear();
  vi.unstubAllGlobals();
});

describe('DownloadPage (#78)', () => {
  it('shows the latest version and size, the stable APK link, the QR code and iPhone steps', async () => {
    stubGitHub('ok');
    renderIn(<DownloadPage />);

    expect(await screen.findByText(/Version 1\.0\.4 · 3\.1 MB/)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Download for Android' })).toHaveAttribute('href', APK);
    expect(screen.getByAltText(/QR code/)).toHaveAttribute('src', '/download-qr.svg');
    expect(screen.getByRole('heading', { name: 'iPhone and iPad' })).toBeInTheDocument();
    expect(screen.getByText('Add to Home Screen')).toBeInTheDocument();
  });

  it('GitHub unreachable: the link still works', async () => {
    stubGitHub('down');
    renderIn(<DownloadPage />);
    expect(await screen.findByText(/details unavailable right now/)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Download for Android' })).toHaveAttribute('href', APK);
  });

  it('on an iPhone, the iPhone steps come first', async () => {
    mocks.ios = true;
    stubGitHub('ok');
    renderIn(<DownloadPage />);
    const headings = screen.getAllByRole('heading', { level: 2 }).map((h) => h.textContent);
    expect(headings.indexOf('iPhone and iPad')).toBeLessThan(headings.indexOf('Android'));
    await screen.findByText(/Version 1\.0\.4/);
  });

  it('inside the app: no download, says how updates arrive', () => {
    mocks.native = true;
    const fetch = vi.fn();
    vi.stubGlobal('fetch', fetch);
    renderIn(<DownloadPage />);
    expect(screen.getByRole('heading', { name: "You're using the app" })).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Download for Android' })).not.toBeInTheDocument();
    expect(fetch).not.toHaveBeenCalled();
  });

  it('formatSize', () => {
    expect(formatSize(3_250_000)).toBe('3.1 MB');
  });
});

describe('"Get the app" entry (#78)', () => {
  it('Android browser: the header link and the banner', () => {
    mocks.android = true;
    renderIn(
      <>
        <GetTheAppLink />
        <GetTheAppBanner />
      </>,
    );
    expect(screen.getAllByRole('link', { name: 'Get the app' })).toHaveLength(2);
    expect(screen.getByRole('complementary', { name: 'Get the Android app' })).toBeInTheDocument();
  });

  it.each([
    ['inside the app', { native: true }],
    ['on an iPhone', { ios: true }],
    ['on a computer', {}],
  ])('%s: nothing', (_where, platform) => {
    Object.assign(mocks, platform); // isAndroidBrowser stays false (it is false in the app too)
    const { container } = renderIn(
      <>
        <GetTheAppLink />
        <GetTheAppBanner />
      </>,
    );
    expect(container).toBeEmptyDOMElement();
  });

  it('"Not now" hides the banner for good on this device', async () => {
    mocks.android = true;
    const first = renderIn(<GetTheAppBanner />);
    await userEvent.click(screen.getByRole('button', { name: 'Not now' }));
    expect(screen.queryByRole('complementary')).not.toBeInTheDocument();
    first.unmount();

    renderIn(<GetTheAppBanner />);
    expect(screen.queryByRole('complementary')).not.toBeInTheDocument();
  });
});
