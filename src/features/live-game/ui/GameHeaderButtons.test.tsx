/** The game's header controls (#117): sound, vibration, the connection badge, copying the link. */
import { act, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const device = vi.hoisted(() => ({ canVibrate: true }));
vi.mock('../../../shared/lib/feedback.ts', async (original) => ({
  ...(await original<typeof import('../../../shared/lib/feedback.ts')>()),
  canVibrate: () => device.canVibrate,
}));

const { ConnectionBadge, CopyLinkButton, SoundToggle, VibrationToggle } =
  await import('./GameHeaderButtons.tsx');

beforeEach(() => {
  localStorage.clear();
  device.canVibrate = true;
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe('sound', () => {
  it('on by default; a press turns it off and back on, saved for next time', () => {
    render(<SoundToggle />);
    const button = screen.getByRole('button', { name: /Sound on/ });
    expect(button).toHaveAttribute('aria-pressed', 'true');
    expect(button).toHaveAttribute('title', 'Turn sounds off');
    fireEvent.click(button);
    expect(screen.getByRole('button', { name: /Sound off/ })).toHaveAttribute(
      'aria-pressed',
      'false',
    );
    expect(localStorage.getItem('quickchess.muted')).toBe('1');
    fireEvent.click(screen.getByRole('button', { name: /Sound off/ }));
    expect(screen.getByRole('button', { name: /Sound on/ })).toBeInTheDocument();
  });
});

describe('vibration', () => {
  it('on by default; a press turns it off and on', () => {
    render(<VibrationToggle />);
    fireEvent.click(screen.getByRole('button', { name: /Vibration on/ }));
    const off = screen.getByRole('button', { name: /Vibration off/ });
    expect(off).toHaveAttribute('aria-pressed', 'false');
    expect(off).toHaveAttribute('title', 'Turn vibration on');
    fireEvent.click(off);
    expect(screen.getByRole('button', { name: /Vibration on/ })).toBeInTheDocument();
  });

  it('hidden on devices that can’t vibrate (iPhone)', () => {
    device.canVibrate = false;
    const { container } = render(<VibrationToggle />);
    expect(container).toBeEmptyDOMElement();
  });
});

describe('connection badge', () => {
  it.each([
    ['connecting', 'Connecting…'],
    ['reconnecting', 'Connection lost. Reconnecting…'],
  ] as const)('%s → "%s"', (status, text) => {
    render(<ConnectionBadge status={status} />);
    expect(screen.getByText(text)).toBeInTheDocument();
  });

  it.each(['open', 'ended'] as const)('%s → nothing', (status) => {
    const { container } = render(<ConnectionBadge status={status as never} />);
    expect(container).toBeEmptyDOMElement();
  });
});

describe('copy link', () => {
  it('copies the page address and says so for 2 seconds', async () => {
    vi.useFakeTimers();
    const writeText = vi.fn(async () => {});
    vi.stubGlobal('navigator', { ...navigator, clipboard: { writeText } });
    render(<CopyLinkButton />);
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Copy link' }));
    });
    expect(writeText).toHaveBeenCalledWith(window.location.href);
    expect(screen.getByRole('button', { name: 'Link copied' })).toBeInTheDocument();
    act(() => vi.advanceTimersByTime(2000));
    expect(screen.getByRole('button', { name: 'Copy link' })).toBeInTheDocument();
  });

  it.each([
    ['no clipboard (plain http)', {}],
    [
      'the browser refused',
      { clipboard: { writeText: () => Promise.reject(new Error('denied')) } },
    ],
  ])('%s → the link, selected, to copy by hand', async (_case, extra) => {
    vi.stubGlobal('navigator', { ...navigator, clipboard: undefined, ...extra });
    render(<CopyLinkButton />);
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Copy link' }));
    });
    const box = screen.getByRole('textbox', { name: 'Game link' });
    expect(box).toHaveValue(window.location.href);
    expect(box).toHaveAttribute('readonly');
    fireEvent.focus(box);
  });
});
