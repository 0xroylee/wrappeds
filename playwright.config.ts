import { defineConfig, devices } from '@playwright/test';

// Set E2E_PORT to run beside another checkout; the `preview` script reads the same variable.
const url = `http://127.0.0.1:${process.env.E2E_PORT || 4317}`;

export default defineConfig({
  testDir: 'e2e',
  testMatch: '**/*.pw.ts',
  timeout: 120_000,
  workers: 1,
  reporter: 'list',
  // Entrances are off, so that a test never catches a screen half way in. `e2e/motion.pw.ts` turns them on.
  use: { baseURL: url, contextOptions: { reducedMotion: 'reduce' } },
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
