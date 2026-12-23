---
name: Playwright UI tests
description: Coding rules for the Playwright Test (TypeScript) tests in automation/ui-ts
applyTo: "automation/ui-ts/specs/**/*.ts,automation/ui-ts/playwright.config.ts"
---

# Writing Playwright UI tests

The stack is Playwright Test in TypeScript, as pinned in `automation/ui-ts/package.json`. Don't add packages or upgrade Playwright; the build-file rules apply.

## Locators

- Find elements the way a user or the app's test hooks name them: `getByRole`, `getByLabel`, `getByTestId`. Toolshop marks elements with `data-test="…"`, and the config makes `getByTestId` read that attribute.
- No CSS chains, XPath, `nth-child` or text that changes with the language. If an element has no role, label or `data-test`, say so instead of inventing a fragile selector.

## Waiting and assertions

- **Never `page.waitForTimeout`** or any fixed pause.
- Use web-first assertions, which wait by themselves: `await expect(locator).toBeVisible()`, `toHaveText`, `toHaveCount`, `toHaveURL`.
- Never `expect(await locator.isVisible()).toBe(true)`: it checks once and doesn't wait.
- To check every item in a list, assert that none fails: `await expect(names.filter({ hasNotText: /pliers/i })).toHaveCount(0)`.

## Data and configuration

- Navigate relative to the configured base URL (`page.goto('/')`); never write the host into a test. Another environment is `TOOLSHOP_URL=…`.
- Accounts and passwords come from environment variables, never from the code. When tests need a signed-in user, sign in once in a setup project, save the storage state, and reuse it.
- Tests are independent: each one sets up what it needs. No `test.describe.serial`, no state shared between tests.

## Structure and names

- The test title states the behaviour: `'searching for a product name lists only matching products'`.
- When a test automates a case from the test management system, tag it with the case id: `test('…', { tag: '@SHOPQA-12' }, …)`. Don't tag a new test `@smoke` unless asked: the team decides which tests are smoke.
- Put a page's repeated steps in a small helper or page object only when two tests need them.

## Running

From the repository root: `npm run test:ui`, one file `npm run test:ui -- specs/<file>.spec.ts`, one case `npm run test:ui -- --grep "@SHOPQA-12"`. It runs the `chromium` project only; never run the `setup` project (`npm run auth`, `--project=setup`): that is a person signing in with their account. With an installed browser instead of Playwright's own: `PLAYWRIGHT_CHANNEL=chrome` (or `msedge`).
