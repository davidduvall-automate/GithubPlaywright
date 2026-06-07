import { defineConfig, devices } from '@playwright/test';
import os from 'os';

export default defineConfig({
  testDir: './tests',
  fullyParallel: false,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  workers: 1,
  reporter: [
    ['list'],
    ['allure-playwright', {
      resultsDir: 'allure-results',
      environmentInfo: {
        'Application': 'MyApp (Rating)',
        'Base URL': 'https://subdomain.myapp.com/directory/',
        'User': os.userInfo().username,
        'OS': `${os.type()} ${os.release()}`,
        'Node.js': process.version,
        'Hostname': os.hostname(),
        'Run Type': process.env.CI ? 'CI' : 'Local',
      },
    }],
    ['./lib/global-teardown.ts'],
  ],

  use: {
    baseURL: 'https://subdomain.myapp.com/directory/',
    headless: !!process.env.CI,
    trace: 'on-first-retry',
    screenshot: 'only-on-failure',
    video: 'on-first-retry',
    actionTimeout: 30_000,
    navigationTimeout: 90_000,
  },

  /* Stage3 environment is slow — allow 5 minutes per test */
  timeout: 300_000,

  projects: [
    {
      name: 'chromium',
      use: {
        ...devices['Desktop Chrome'],
        viewport: null,
        deviceScaleFactor: undefined,
        launchOptions: { args: ['--start-maximized'], slowMo: 500 },
      },
    },
  ],
});