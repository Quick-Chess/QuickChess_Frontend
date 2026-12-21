/**
 * `npm run test:coverage`: the unit tests with coverage and an HTML test report, then the summary
 * and landing page (test-reports.mjs) EVEN WHEN TESTS FAIL, so the report shows what failed.
 * Exits with the tests' own exit code. (`a && b` would skip the reports on failure, and `;`
 * doesn't work in npm scripts on Windows.)
 */
import { spawnSync } from 'node:child_process';

const VITEST = ['vitest run --coverage', ...process.argv.slice(2)].join(' ');

// TEST_REPORTS: vitest.config.ts adds the HTML and JSON reporters.
const tests = spawnSync(`npx ${VITEST}`, {
  stdio: 'inherit',
  shell: true,
  env: { ...process.env, TEST_REPORTS: '1' },
});
const reports = spawnSync('node scripts/test-reports.mjs', { stdio: 'inherit', shell: true });
process.exit((tests.status ?? 1) || (reports.status ?? 0));
