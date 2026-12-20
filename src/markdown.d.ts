/** Markdown files imported as text (next.config.ts turbopack.rules; vitest.config.ts). */
declare module '*.md' {
  const content: string;
  export default content;
}
