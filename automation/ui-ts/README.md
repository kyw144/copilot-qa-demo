# UI tests: Playwright Test in TypeScript

UI tests for [Toolshop](https://practicesoftwaretesting.com), a public practice web shop. The app marks its elements with `data-test="…"`, and the config makes `getByTestId()` read that attribute.

| File | What it is |
|---|---|
| `specs/product-search.spec.ts` | Written by hand: the example the coding rules point at. Tagged `@smoke`. |
| `specs/product-price-filter.spec.ts`, `specs/product-price-sort.spec.ts` | Automated from published test cases, and tagged with their TMS ids. |
| `specs/auth.setup.ts` | Signs in once and saves the session for tests and for the `playwright-auth` MCP server. Run it with `npm run auth`; `npm run test:ui` leaves it out. |
| `playwright.config.ts` | Base URL, the `data-test` attribute, and two projects: `setup` (the sign-in) and `chromium` (the tests). |

## Run

From the repository root (the same scripts exist in this folder without the `:ui` suffix):

```powershell
npm run ui:install                                   # once: installs Playwright here
$env:PLAYWRIGHT_CHANNEL = "chrome"                   # use your installed Chrome (or "msedge"), or install Playwright's own Chromium:
                                                     #   npm --prefix automation/ui-ts exec -- playwright install chromium
npm run test:ui                                      # all tests
npm run test:ui -- specs/product-search.spec.ts      # one file
npm run test:ui -- --grep "@SHOPQA-12"              # one test case, by its TMS id (specs the automate-ui-tests skill writes carry them)
npm run report:ui                                    # the HTML report of the last run
```

`npm run doctor` says what is missing on your machine.

## Environment variables

| Variable | Default | What for |
|---|---|---|
| `TOOLSHOP_URL` | `https://practicesoftwaretesting.com` | the app under test; tests only use paths (`page.goto('/')`) |
| `PLAYWRIGHT_CHANNEL` | Playwright's own Chromium | `chrome` or `msedge` to use a browser you already have |
| `TOOLSHOP_EMAIL`, `TOOLSHOP_PASSWORD` | none | the customer account `npm run auth` signs in with |

## Signed-in tests

Pages behind sign-in (the account, invoices, checkout) need a saved session. A person makes it, once:

```powershell
$env:TOOLSHOP_EMAIL = "<email>"; $env:TOOLSHOP_PASSWORD = "<password>"
npm run auth
```

It writes `playwright/.auth/customer.json`, which is git-ignored and holds a live session: don't share it. A test uses it with `test.use({ storageState: 'playwright/.auth/customer.json' })`, and the `playwright-auth` MCP server in `.mcp.json` starts with it. Copilot can't run `npm run auth`: the guard hook in `.github/hooks` denies it, because it signs in with a person's account.

## Tags

A test that automates a test case carries its TMS case id (`{ tag: '@SHOPQA-12' }`): automation starts from published cases. `@smoke` is the team's choice, never added by Copilot unasked. Filter with `--grep`.

## Rules Copilot follows here

[`.github/instructions/playwright-tests.instructions.md`](../../.github/instructions/playwright-tests.instructions.md) loads whenever Copilot edits a spec or the config: role, label or test-id locators, web-first assertions, no fixed waits, no host in tests.
