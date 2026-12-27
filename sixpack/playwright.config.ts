import { existsSync } from 'node:fs';
import { defineConfig, devices } from '@playwright/test';

const port = Number(process.env.PLAYWRIGHT_PORT || 4173);
const testBuild = `node_modules/.cache/sixpack-playwright-${port}`;
const baseURL = `http://127.0.0.1:${port}`;
const chromiumPath = process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE ||
  (existsSync('/usr/bin/chromium') ? '/usr/bin/chromium' : undefined);

export default defineConfig({
  testDir: './tests',
  timeout: 120_000,
  expect: { timeout: 8000 },
  outputDir: process.env.PLAYWRIGHT_OUTPUT_DIR || 'test-results',
  fullyParallel: true,
  forbidOnly: Boolean(process.env.CI),
  workers: 2,
  reporter: 'list',
  use: {
    ...devices['Desktop Chrome'],
    baseURL,
    actionTimeout: 8000,
    launchOptions: { executablePath: chromiumPath },
    trace: 'retain-on-failure',
  },
  webServer: {
    command: `npx vite build --outDir ${testBuild} && npm run preview -- --outDir ${testBuild} --bypass-lock --host 127.0.0.1 --port ${port} --strictPort`,
    url: baseURL,
    reuseExistingServer: false,
  },
});
