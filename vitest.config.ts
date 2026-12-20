/**
 * Tests (npm test): Vitest + React Testing Library in a simulated browser (jsdom). No backend is
 * needed: tests replace fetch and WebSocket with fakes. Next.js isn't involved; this config only
 * mirrors what the app's build needs (React, Markdown as text, the @/ alias).
 */
import react from '@vitejs/plugin-react';
import { fileURLToPath } from 'node:url';
import { defineConfig, type Plugin } from 'vitest/config';

/** `import page from './x.md'` → the file's text (like the raw-loader rule in next.config.ts). */
const markdownAsText: Plugin = {
  name: 'markdown-as-text',
  enforce: 'pre',
  transform(code, id) {
    if (!id.endsWith('.md')) return null;
    return { code: `export default ${JSON.stringify(code)};`, map: null };
  },
};

export default defineConfig({
  plugins: [react(), markdownAsText],
  resolve: { alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) } },
  test: {
    environment: 'jsdom',
    setupFiles: ['./src/test/setup.ts'],
    include: ['src/**/*.test.{ts,tsx}'],
  },
});
