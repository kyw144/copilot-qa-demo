---
name: automate-ui-tests
description: Turns published test cases from the test management system into Playwright UI tests in TypeScript, whoever wrote them. Finds the cases by id, Jira key, suite, or as the automation backlog (to be automated, e2e layer), walks their steps in a real browser with the Playwright MCP server to find stable locators, writes the specs in automation/ui-ts, runs them, and reports what passed, what failed and whether a failure is the test or the product. Use when the user asks to automate test cases, write UI, end-to-end or Playwright tests, turn a ticket's or a colleague's TMS cases into UI tests, or work through the automation backlog.
---

# Automate test cases as Playwright UI tests

Published cases go out of date when the app changes, so a case can name a control the app no longer has. That is a finding to report, as step 3 says, never a reason to map the step onto another control.

The user names published cases: TMS case ids, a Jira key, a suite, or the automation backlog. They get Playwright specs in `automation/ui-ts/specs/`, a test run, and a short report.

All commands below run from the repository root. `npm run doctor` tells you, and the user, what is missing on this machine: run it first when anything below fails in a way you don't recognise.

## 1. Pick the cases from the TMS

Automation starts from published cases. The TMS holds every tester's cases, yours and your colleagues', so a case someone else wrote by hand is automated the same way as one designed here. Each test is tagged with its case's TMS id.

| The user names | Find the cases with |
|---|---|
| case ids (`SHOPQA-3`) | `qase_get` for each |
| a Jira key | [Find cases by Jira key](../cover-story/references/existing-coverage.md#find-cases-by-jira-key). Match the exact Qase tag, not the case title. |
| a suite | `qase_project_context` for its id, then `qase_list` with `filters: { "suite_id": <id>, "status": "actual" }` |
| "what's waiting for automation", the automation backlog | `qase_list` with `filters: { "automation": "to be automated", "layer": "e2e", "status": "actual" }` |

Use `limit: 100` and follow `next_offset` until it is `null`. Then `qase_get` every case you will automate: its steps as they are in the TMS are what you automate, even where a design file in this repository says otherwise, because a tester may have changed the case since.

- Automate the cases with layer `e2e` and automation `to be automated`. List what you skip and why: an `api` case belongs to `automate-api-tests`, a `manual` case needs a person.
- A case marked `automated`: look for a test that already carries its tag (`@SHOPQA-3`) in `automation/ui-ts/specs/`. If there is one, don't write a second. If there is none, say that the TMS calls it automated but this repository has no test for it, and ask before writing one.
- A ticket whose design is in `test-design/<KEY>/` but has no `tms_id`s yet isn't published: don't automate from the file. Say that automation starts from published cases, and offer to publish it first (the `tms-publishing` skill; the design needs a person's approval before that).

## 2. Check that the app has the feature

The app is at the base URL of `automation/ui-ts/playwright.config.ts` (`TOOLSHOP_URL`, or the default there). Open it with the `playwright` MCP server and find the page the first case starts on.

- **The feature isn't in the app:** don't write a test for it, not even a skipped one or a placeholder: a test for a page that doesn't exist proves nothing. Report the case as "not automated: <what is missing> isn't in the app at <URL>", and go on with the other cases.
- **The case names data the app doesn't have** (products, prices, users from the case's preconditions): don't invent it, and don't assert on values that aren't there. Check the rule on the data the app has, say so in a comment above the test, and list it in the report as an assumption.
- **The Playwright MCP server doesn't start or can't open a browser:** stop. Without the walk in step 3 every locator would be a guess. Tell the user what failed and to run `npm run doctor`.

### Pages behind sign-in

Use the `playwright-auth` server: it starts with the session saved in `automation/ui-ts/playwright/.auth/customer.json`.

- **Every `playwright-auth` call fails with "Error reading storage state":** the session hasn't been saved. A person saves it, once: they set `TOOLSHOP_EMAIL` and `TOOLSHOP_PASSWORD`, then run `npm run auth`. Give the user those steps, skip the signed-in cases (report them as "not automated: no saved login"), and go on with the rest. Don't retry the server.
- Never type an email or password into the login form yourself, never run `npm run auth` or the `setup` project (the guard hook denies it), and never put an account in a test.

## 3. Walk each case in the browser

For every step: do it with the browser tools (`browser_navigate`, `browser_click`, `browser_type`, `browser_select_option`), read the page with `browser_snapshot`, and note the locator a test can rely on: role and name, label, or `data-test` id. Check the expected result on the page as you go.

Where the page doesn't do what the case expects, that is a finding, not something to work around:

- **A control or behaviour the case names isn't there** (the case says "+ and − buttons", the app has a number field; the case says the line disappears at 0, the app keeps it): don't map the step onto another control, and don't test something else under the case's title. Either the case is out of date or the app has a defect, and a person decides which. Report the case as "not automated: step <n> expects <x>, the app has <y>", and offer two ways on: the user updates the case (a design change a person reviews), or you draft a defect.
- **Different data** (another product, another price) is not such a finding: adapt as step 2 says.
- **No role, label or `data-test` for an element a step needs:** don't fall back to a CSS class, an `nth()` or XPath. Report the step and suggest that the developers add a `data-test` attribute; automate the other cases.

Don't submit anything irreversible (an order, a payment, a message to support) unless the user confirms that the environment is a test environment.

## 4. Write the specs

Follow the Playwright test instructions (`.github/instructions/playwright-tests.instructions.md`), which load when you edit a spec. In short:

- One test per case in `automation/ui-ts/specs/<feature>.spec.ts`. The title is the case title, the tag is the TMS id (`{ tag: '@SHOPQA-12' }`).
- Each case step is a `test.step('<the step's action>', …)`, and its expected result becomes web-first assertions.
- Locators from step 3 only; no CSS chains, XPath or fixed waits.
- A signed-in test uses the saved state: `test.use({ storageState: 'playwright/.auth/customer.json' })`.

## 5. Run and report

1. Run: `npm run test:ui -- specs/<file>.spec.ts`. It runs the `chromium` project only.
2. When it can't run, fix the setup, not the test:
   - `Cannot find module '@playwright/test'`: run `npm run ui:install` (it installs the pinned versions from the lock file and changes no file), then run again.
   - `Executable doesn't exist` or a browser that won't launch: Playwright's own Chromium isn't installed. If `npm run doctor` finds Chrome or Edge, run again with `PLAYWRIGHT_CHANNEL` set to `chrome` or `msedge` for that command. Don't download a browser without asking.
   - The command is refused (by a hook, by the session's permissions, or because nobody can approve it): don't work around it. The tests are "not run".
3. **Every test fails at once, or the errors are network errors, timeouts on the first page, a 429 or 5xx, or an empty product list:** the app didn't answer; Toolshop is a public demo that is sometimes slow or re-seeds its catalog. Run once more, and check the Toolshop line of `npm run doctor`. If it still fails, the tests are "not run: the app didn't answer". Never report that as a defect, and don't change a test because of it.
4. Otherwise a failure of a test that ran is one of two things. A test bug (a wrong locator, a missing wait for navigation): fix the test and run again. A product that behaves differently from the case: never change the assertion to make it pass. Report the step, the expected and the actual result as a possible defect, and offer to draft a Jira bug; post it only when the user agrees.
5. Report a table: case, test, result, note. The result is what the test runner said: `passed`, `failed: test bug fixed`, `failed: possible defect`, `not run` (say why, and give the command for the user to run), or `not automated` (say why). Checking the steps by hand in the browser is not a run: never write "passed" or "verified" for a test the runner didn't pass.
6. Name the steps that rest on an assumption of the design or on data the app doesn't have.
7. Offer to mark the cases whose tests passed as automated in the TMS: `qase_case_update` with `automation: "automated"` for each. It writes to the TMS the whole team shares, so the user is asked first. Only cases the runner passed.

## Boundaries

- Write only in `automation/ui-ts/specs/`. Don't add packages, change the Playwright version or edit the config.
- Accounts and passwords come from environment variables, never from the code or the chat.
