/** The docs' Markdown (#117): headings with links, every kind of link, code, tables, callouts. */
import { render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { describe, expect, it, vi } from 'vitest';

vi.mock('./Mermaid.tsx', () => ({
  Mermaid: ({ code }: { code: string }) => <div data-testid="diagram">{code}</div>,
}));
const { Markdown } = await import('./Markdown.tsx');

const show = (text: string) =>
  render(
    <MemoryRouter>
      <Markdown>{text}</Markdown>
    </MemoryRouter>,
  );

describe('Markdown', () => {
  it('h2–h4 get an id and a "#" link to themselves; h1 stays plain', () => {
    show('# Title\n\n## Getting started\n\n### Your account\n\n#### Small print');
    for (const [level, id] of [
      [2, 'getting-started'],
      [3, 'your-account'],
      [4, 'small-print'],
    ] as const) {
      const heading = screen.getByRole('heading', { level });
      expect(heading).toHaveAttribute('id', id);
      expect(within(heading).getByRole('link', { name: 'Link to this section' })).toHaveAttribute(
        'href',
        `#${id}`,
      );
    }
    expect(within(screen.getByRole('heading', { level: 1 })).queryByRole('link')).toBeNull();
  });

  it('links: other docs stay in the app, web links open a new tab, the rest are left alone', () => {
    show(
      '[guide](user-guide.md) · [site](https://example.com/) · [mail](mailto:a@b.c) · [top](#top)',
    );
    expect(screen.getByRole('link', { name: 'guide' })).toHaveAttribute(
      'href',
      expect.stringContaining('/docs/'),
    );
    const web = screen.getByRole('link', { name: /site/ });
    expect(web).toHaveAttribute('target', '_blank');
    expect(web).toHaveAttribute('rel', 'noopener noreferrer');
    expect(screen.getByRole('link', { name: 'mail' })).toHaveAttribute('href', 'mailto:a@b.c');
    expect(screen.getByRole('link', { name: 'top' })).toHaveAttribute('href', '#top');
    expect(screen.getByRole('link', { name: 'top' })).not.toHaveAttribute('target');
  });

  it('code: inline stays inline; fenced blocks and multi-line code become blocks; mermaid is a diagram', () => {
    const { container } = show(
      'Run `npm test` now.\n\n```bash\nnpm ci\nnpm test\n```\n\n```mermaid\ngraph TD; A-->B\n```',
    );
    expect(screen.getByText('npm test').tagName).toBe('CODE');
    expect(screen.getByText('npm test').closest('pre')).toBeNull();
    expect(container.querySelector('pre code')?.textContent).toBe('npm ci\nnpm test');
    expect(screen.getByTestId('diagram')).toHaveTextContent('graph TD; A-->B');
  });

  it('tables are wrapped so they scroll sideways on phones', () => {
    const { container } = show('| A | B |\n| - | - |\n| 1 | 2 |');
    const table = screen.getByRole('table');
    expect(table.parentElement?.className).toContain('overflow-x-auto');
    expect(container.querySelectorAll('td')).toHaveLength(2);
  });

  it.each(['NOTE', 'TIP', 'IMPORTANT', 'WARNING', 'CAUTION'])(
    '> [!%s] becomes a labelled callout without the marker',
    (kind) => {
      show(`> [!${kind}]\n> Read this.`);
      const label = kind[0] + kind.slice(1).toLowerCase();
      const callout = screen.getByLabelText(label);
      expect(callout).toHaveTextContent('Read this.');
      expect(callout).not.toHaveTextContent(`[!${kind}]`);
    },
  );

  it('a marker on the same line as the text; an unknown marker or a plain quote stays a note', () => {
    show(
      '> [!TIP] Same line.\n\n> [!WHATEVER] Not a kind.\n\n> Just a quote.\n\n> **Bold** first.',
    );
    expect(screen.getByLabelText('Tip')).toHaveTextContent('Same line.');
    const notes = screen.getAllByLabelText('Note');
    expect(notes.map((n) => n.textContent)).toEqual(
      expect.arrayContaining([
        expect.stringContaining('[!WHATEVER] Not a kind.'),
        expect.stringContaining('Just a quote.'),
        expect.stringContaining('Bold first.'),
      ]),
    );
  });

  it('a marker alone, with nothing after it, leaves an empty callout (no stray paragraph)', () => {
    show('> [!WARNING]');
    const callout = screen.getByLabelText('Warning');
    // Only the callout's own header paragraph remains.
    expect(callout.querySelectorAll('p')).toHaveLength(1);
    expect(callout.textContent).toMatch(/^\W*Warning\s*$/);
  });
});
