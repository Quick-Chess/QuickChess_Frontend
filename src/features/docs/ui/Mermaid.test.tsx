/** Diagrams in the docs (#117): drawn once Mermaid loads, the source shown if it can't be drawn. */
import { render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

const mermaid = vi.hoisted(() => ({
  initialize: vi.fn(),
  render: vi.fn(async (_id: string, code: string) => ({ svg: `<svg data-code="${code}"></svg>` })),
}));
vi.mock('mermaid', () => ({ default: mermaid }));

const { Mermaid } = await import('./Mermaid.tsx');

afterEach(() => {
  vi.mocked(console.warn).mockRestore?.();
});

describe('Mermaid diagrams', () => {
  it('shows "Drawing diagram…" first, then the drawing; Mermaid set up once, strict', async () => {
    const { container } = render(<Mermaid code="graph TD; A-->B" />);
    expect(screen.getByText('Drawing diagram…')).toBeInTheDocument();
    await waitFor(() => expect(container.querySelector('svg[data-code]')).not.toBeNull());
    expect(screen.queryByText('Drawing diagram…')).not.toBeInTheDocument();
    expect(screen.getByText('Diagram')).toBeInTheDocument();
    // Diagrams can't run scripts or contain HTML.
    expect(mermaid.initialize).toHaveBeenCalledTimes(1);
    expect(mermaid.initialize).toHaveBeenCalledWith(
      expect.objectContaining({ securityLevel: 'strict', startOnLoad: false }),
    );
  });

  it('draws every diagram with the same Mermaid (not set up again), each with its own id', async () => {
    mermaid.render.mockClear();
    render(
      <>
        <Mermaid code="graph TD; A-->B" />
        <Mermaid code="graph TD; C-->D" />
      </>,
    );
    await waitFor(() => expect(mermaid.render).toHaveBeenCalledTimes(2));
    // Mock call counts start from zero in each test: none here means it was not set up again.
    expect(mermaid.initialize).not.toHaveBeenCalled();
    const ids = mermaid.render.mock.calls.map(([id]) => id);
    // Only letters and digits: Mermaid uses the id in CSS selectors.
    for (const id of ids) expect(id).toMatch(/^mermaid-[a-zA-Z0-9]+$/);
    expect(new Set(ids).size).toBe(2);
  });

  it('a diagram Mermaid can’t draw shows its source instead, with a warning', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    mermaid.render.mockRejectedValueOnce(new Error('Parse error on line 1'));
    render(<Mermaid code="graph TD; A--;B" />);
    expect(await screen.findByText('graph TD; A--;B')).toBeInTheDocument();
    expect(warn).toHaveBeenCalled();
  });

  it('leaving the page before the drawing is done is fine', async () => {
    let finish!: (value: { svg: string }) => void;
    mermaid.render.mockReturnValueOnce(new Promise((resolve) => (finish = resolve)));
    const { unmount } = render(<Mermaid code="graph TD; A-->B" />);
    unmount();
    finish({ svg: '<svg></svg>' });
    await Promise.resolve();
  });

  it('a failure after leaving the page is ignored too', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    let fail!: (error: Error) => void;
    mermaid.render.mockReturnValueOnce(new Promise((_, reject) => (fail = reject)));
    const { unmount } = render(<Mermaid code="x" />);
    unmount();
    fail(new Error('late'));
    await Promise.resolve();
  });
});
