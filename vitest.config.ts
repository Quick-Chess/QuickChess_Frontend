/**
 * Tests (npm test): Vitest + React Testing Library in a simulated browser (jsdom). No backend is
 * needed: tests replace fetch and WebSocket with fakes. Next.js isn't involved; this config only
 * mirrors what the app's build needs (React, Markdown as text, the @/ alias).
 *
 * Coverage and the HTML test report: `npm run test:coverage` (#118). Reports go to `reports/`:
 * `reports/tests/index.html` (every test), `reports/coverage/index.html` (every line), and
 * `reports/index.html`, a page linking both with the totals (scripts/test-reports.mjs).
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
    // npm run test:coverage (TEST_REPORTS=1) adds an HTML report of every test and a JSON file of
    // the results (for the summary) in reports/tests.
    ...(process.env.TEST_REPORTS && {
      // Coverage instruments every line and slows the whole suite: allow 15 s per test there
      // (plain `npm test` keeps Vitest's 5 s). Two tests timed out under coverage only.
      testTimeout: 15_000,
      reporters: [
        'default',
        ['html', { outputDir: 'reports/tests' }],
        ['json', { outputFile: 'reports/tests/results.json' }],
      ],
    }),
    coverage: {
      provider: 'v8',
      // Every source file, also ones no test imports (they count as 0%, not as missing).
      include: ['src/**/*.{ts,tsx}'],
      exclude: [
        'src/**/*.test.{ts,tsx}',
        'src/test/**', // test helpers
        'src/**/*.d.ts',
        'src/**/testData.ts', // sample data for tests
        'src/app/**/page.tsx', // Next.js entry stubs: only render <ClientApp />
        'src/app/layout.tsx',
      ],
      reportsDirectory: 'reports/coverage',
      reporter: ['html', 'json-summary', 'text-summary'],
      // Also when a test fails: the report should show the failure next to the coverage.
      reportOnFailure: true,
      // No percentage gate (the user's choice, #118): a PR fails only when a test fails.
    },
  },
});
