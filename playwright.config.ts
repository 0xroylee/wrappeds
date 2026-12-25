import { defineConfig, devices } from '@playwright/test';

const url = 'http://127.0.0.1:4317';

export default defineConfig({
  testDir: 'e2e',
  testMatch: '**/*.pw.ts',
  timeout: 120_000,
  workers: 1,
  reporter: 'list',
  use: { baseURL: url },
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
