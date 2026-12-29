import fs from 'node:fs';
import { defineConfig, devices } from '@playwright/test';

const systemChromium = '/run/current-system/sw/bin/chromium';
const executablePath =
  process.env.PLAYWRIGHT_CHROMIUM_PATH ||
  (fs.existsSync(systemChromium) ? systemChromium : undefined);
const baseURL = process.env.PLAYWRIGHT_BASE_URL ?? 'http://127.0.0.1:4319';

export default defineConfig({
  testDir: './tests',
  timeout: 45_000,
  expect: { timeout: 7_000 },
  fullyParallel: true,
  forbidOnly: Boolean(process.env.CI),
  retries: process.env.CI ? 1 : 0,
  workers: process.env.CI ? 2 : undefined,
  reporter: [['list']],
  use: {
    baseURL,
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
    launchOptions: executablePath
      ? { executablePath, args: ['--no-sandbox'] }
      : { args: ['--no-sandbox'] },
  },
  projects: [
    {
      name: 'desktop-1440x1000',
      use: {
        ...devices['Desktop Chrome'],
        viewport: { width: 1440, height: 1000 },
      },
    },
    {
      name: 'mobile-390x844',
      use: {
        ...devices['Desktop Chrome'],
        viewport: { width: 390, height: 844 },
        isMobile: true,
        hasTouch: true,
        deviceScaleFactor: 2,
      },
    },
  ],
  webServer: process.env.PLAYWRIGHT_BASE_URL
    ? undefined
    : {
        // Never reuse a server on this port: another project may already be listening there.
        command: 'npm run preview -- --host 127.0.0.1 --port 4319 --strictPort',
        url: 'http://127.0.0.1:4319',
        reuseExistingServer: false,
        timeout: 120_000,
      },
});
