import { defineConfig, devices } from '@playwright/test';

// Toolshop marks its elements with data-test="…", so getByTestId() reads that attribute.
// The base URL comes from TOOLSHOP_URL; tests navigate relative to it (page.goto('/')).
// PLAYWRIGHT_CHANNEL=msedge (or chrome) uses an installed browser instead of Playwright's own Chromium.
export default defineConfig({
  testDir: './specs',
  fullyParallel: true,
  retries: process.env.CI ? 2 : 0,
  reporter: [['list'], ['html', { open: 'never' }]],
  use: {
    baseURL: process.env.TOOLSHOP_URL ?? 'https://practicesoftwaretesting.com',
    testIdAttribute: 'data-test',
    headless: true,
    trace: 'retain-on-failure',
  },
  projects: [
    // `npm run auth`: signs in once and saves playwright/.auth/customer.json (see specs/auth.setup.ts).
    { name: 'setup', testMatch: /auth\.setup\.ts/, use: { channel: process.env.PLAYWRIGHT_CHANNEL } },
    { name: 'chromium', use: { ...devices['Desktop Chrome'], channel: process.env.PLAYWRIGHT_CHANNEL } },
  ],
});
