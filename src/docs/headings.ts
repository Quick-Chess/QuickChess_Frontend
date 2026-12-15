/**
 * Heading ids, the same way GitHub makes them, so a link like "issues.md#h1-the-websocket-…"
 * works both in the repository and on the docs pages.
 */

/** "Phase 3 — Accounts" → "phase-3--accounts" (GitHub's rule: punctuation dropped, spaces → -). */
export function slugify(text: string): string {
  return text
    .trim()
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s_-]/gu, '')
    .replace(/\s/g, '-');
}

/** The few hast (HTML tree) shapes the plugin below needs. */
interface HastNode {
  type: string;
  tagName?: string;
  value?: string;
  properties?: Record<string, unknown>;
  children?: HastNode[];
}

function textOf(node: HastNode): string {
  if (node.type === 'text') return node.value ?? '';
  return (node.children ?? []).map(textOf).join('');
}

const HEADINGS = new Set(['h2', 'h3', 'h4']);

/**
 * rehype plugin: gives every h2–h4 an id from its text, unique within the page (a repeated
 * heading gets "-1", "-2", …, like GitHub).
 */
export function rehypeHeadingIds() {
  return (tree: HastNode) => {
    const used = new Map<string, number>();
    const visit = (node: HastNode) => {
      if (node.type === 'element' && node.tagName && HEADINGS.has(node.tagName)) {
        const base = slugify(textOf(node));
        const count = used.get(base) ?? 0;
        used.set(base, count + 1);
        node.properties = { ...node.properties, id: count === 0 ? base : `${base}-${count}` };
      }
      node.children?.forEach(visit);
    };
    visit(tree);
  };
}
