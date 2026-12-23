import { test as setup, expect } from '@playwright/test';

// Signs in once as the test customer and saves the browser state, so that tests (and the
// `playwright-auth` MCP server in .mcp.json) start signed in instead of logging in every time.
// The account comes from the environment, never from the code:
//   TOOLSHOP_EMAIL, TOOLSHOP_PASSWORD   then: npm run auth   (from the repository root or automation/ui-ts)
// A person runs it, not Copilot: the guard hook in .github/hooks denies `npm run auth` to Copilot.
// The state file is git-ignored and holds a live session: don't share it.
export const CUSTOMER_STATE = 'playwright/.auth/customer.json';

setup('sign in as the test customer and save the session', async ({ page }) => {
  const email = process.env.TOOLSHOP_EMAIL;
  const password = process.env.TOOLSHOP_PASSWORD;
  if (!email || !password) {
    console.log('Nothing saved: set TOOLSHOP_EMAIL and TOOLSHOP_PASSWORD first (PowerShell: $env:TOOLSHOP_EMAIL = "…"), then run npm run auth again.');
  }
  setup.skip(!email || !password, 'TOOLSHOP_EMAIL and TOOLSHOP_PASSWORD are not set.');

  await page.goto('/auth/login');
  await page.getByTestId('email').fill(email!);
  await page.getByTestId('password').fill(password!);
  await page.getByTestId('login-submit').click();

  await expect(page).toHaveURL(/\/account/);
  await expect(page.getByTestId('nav-sign-in')).toBeHidden();
  await page.context().storageState({ path: CUSTOMER_STATE });
});
