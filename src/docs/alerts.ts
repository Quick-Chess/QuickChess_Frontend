/**
 * GitHub-style alerts: a blockquote whose first line is "[!NOTE]", "[!TIP]", "[!IMPORTANT]",
 * "[!WARNING]" or "[!CAUTION]" becomes a coloured callout. GitHub renders the same syntax, so the
 * Markdown files look right in the repository too.
 */

export const ALERT_KINDS = ['note', 'tip', 'important', 'warning', 'caution'] as const;
export type AlertKind = (typeof ALERT_KINDS)[number];

interface HastNode {
  type: string;
  tagName?: string;
  value?: string;
  properties?: Record<string, unknown>;
  children?: HastNode[];
}

const MARKER = /^\s*\[!(\w+)\][ \t]*\r?\n?/;

/** rehype plugin: marks alert blockquotes with data-alert="<kind>" and removes the marker. */
export function rehypeAlerts() {
  return (tree: HastNode) => {
    const visit = (node: HastNode) => {
      if (node.type === 'element' && node.tagName === 'blockquote') markAlert(node);
      node.children?.forEach(visit);
    };
    visit(tree);
  };
}

function markAlert(blockquote: HastNode) {
  const paragraph = blockquote.children?.find((child) => child.type === 'element');
  if (paragraph?.tagName !== 'p') return;
  const first = paragraph.children?.[0];
  if (first?.type !== 'text') return;
  const match = MARKER.exec(first.value ?? '');
  const kind = match?.[1]?.toLowerCase();
  if (!match || !ALERT_KINDS.includes(kind as AlertKind)) return;

  first.value = (first.value ?? '').slice(match[0].length);
  // A marker on its own line leaves an empty text node, or an empty paragraph.
  if (first.value === '') paragraph.children!.shift();
  if (paragraph.children!.length === 0) {
    blockquote.children = blockquote.children!.filter((child) => child !== paragraph);
  }
  blockquote.properties = { ...blockquote.properties, dataAlert: kind };
}
