import { defineConfig, devices } from '@playwright/test';

// Set E2E_PORT to run beside another checkout; the `preview` script reads the same variable.
const url = `http://127.0.0.1:${process.env.E2E_PORT || 4317}`;
// Set by GitHub Actions. A run on your own machine is not changed by what depends on it.
const ci = !!process.env.CI;

export default defineConfig({
  testDir: 'e2e',
  testMatch: '**/*.pw.ts',
  timeout: 120_000,
  workers: 1,
  forbidOnly: ci,
  // The hosted Intel Mac that runs WebKit takes several times longer to prepare photos than a developer's Mac. A
  // wait written into a test keeps its own length.
  expect: { timeout: ci ? 15_000 : 5_000 },
  // In CI a missing reference picture fails the test, and none is written.
  updateSnapshots: ci ? 'none' : 'missing',
  reporter: ci ? [['list'], ['html', { open: 'never' }], ['json', { outputFile: 'test-results/results.json' }]] : 'list',
  // Preview playback is a core journey. Reduced motion is exercised separately in adjustments.pw.ts.
  use: {
    baseURL: url,
    contextOptions: { reducedMotion: 'no-preference' },
    ...(ci && { trace: 'retain-on-failure', screenshot: 'only-on-failure' }),
  },
  projects: [
    { name: 'chromium', use: { ...devices['Pixel 7'] } },
    { name: 'webkit', use: { ...devices['iPhone 13'] } },
  ],
  webServer: {
    command: 'bun run preview',
    url,
    env: { WRANGLER_SEND_METRICS: 'false' },
    reuseExistingServer: false,
  },
});
