/** The win confetti (#116): two cannons, gravity, a fade at the end, and reduced motion. */
import { render } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Confetti } from './Confetti.tsx';

function fakeContext() {
  return {
    globalAlpha: 1,
    fillStyle: '',
    clearRect: vi.fn(),
    save: vi.fn(),
    restore: vi.fn(),
    translate: vi.fn(),
    rotate: vi.fn(),
    fillRect: vi.fn(),
  };
}

let ctx: ReturnType<typeof fakeContext> | null;
let frames: FrameRequestCallback[];
let reducedMotion: boolean;

beforeEach(() => {
  ctx = fakeContext();
  frames = [];
  reducedMotion = false;
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation(
    () => ctx as unknown as CanvasRenderingContext2D,
  );
  vi.stubGlobal(
    'matchMedia',
    vi.fn(() => ({ matches: reducedMotion })),
  );
  vi.stubGlobal(
    'requestAnimationFrame',
    vi.fn((callback: FrameRequestCallback) => frames.push(callback)),
  );
  vi.stubGlobal('cancelAnimationFrame', vi.fn());
  vi.spyOn(performance, 'now').mockReturnValue(0);
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

/** Runs the newest animation frame at time `now` (ms after the start). */
const step = (now: number) => frames.at(-1)!(now);

describe('Confetti', () => {
  it('is decoration only: hidden from screen readers and never catches taps', () => {
    const { container } = render(<Confetti />);
    const canvas = container.querySelector('canvas')!;
    expect(canvas).toHaveAttribute('aria-hidden', 'true');
    expect(canvas.className).toContain('pointer-events-none');
  });

  it('fills the window and shoots 180 pieces, half from each bottom corner', () => {
    window.innerWidth = 400;
    window.innerHeight = 300;
    const { container } = render(<Confetti />);
    const canvas = container.querySelector('canvas')!;
    expect([canvas.width, canvas.height]).toEqual([400, 300]);

    step(16);
    expect(ctx!.fillRect).toHaveBeenCalledTimes(180);
    const xs = ctx!.translate.mock.calls.map(([x]) => x as number);
    expect(xs.filter((x) => x < 200)).toHaveLength(90); // left cannon, moving right
    expect(xs.filter((x) => x > 200)).toHaveLength(90); // right cannon, moving left
    // Every piece starts going up (y below the bottom edge after one step).
    for (const [, y] of ctx!.translate.mock.calls) expect(y as number).toBeLessThan(300);
  });

  it('keeps animating, fades out over the last second, then clears and stops', () => {
    render(<Confetti />);
    step(1000);
    expect(ctx!.globalAlpha).toBe(1);
    expect(frames).toHaveLength(2);

    step(4000); // within the last second: half faded
    expect(ctx!.globalAlpha).toBeCloseTo(0.5);

    const before = frames.length;
    step(4600); // past 4.5 s: cleared, no more frames
    expect(ctx!.globalAlpha).toBe(0);
    expect(frames).toHaveLength(before);
    expect(ctx!.clearRect).toHaveBeenCalledTimes(4);
  });

  it('stops the animation when it leaves the screen', () => {
    const { unmount } = render(<Confetti />);
    unmount();
    expect(cancelAnimationFrame).toHaveBeenCalled();
  });

  it('players who asked for reduced motion get no confetti', () => {
    reducedMotion = true;
    render(<Confetti />);
    expect(frames).toHaveLength(0);
  });

  it('no 2D canvas (very old browser) → nothing, no error', () => {
    ctx = null;
    expect(() => render(<Confetti />)).not.toThrow();
    expect(frames).toHaveLength(0);
  });
});
