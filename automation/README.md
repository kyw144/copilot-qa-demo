# Automation examples

Two deliberately small test projects against [Toolshop](https://practicesoftwaretesting.com), a public practice web shop with a REST API. They show how Copilot writes test code under a team's rules, from approved test cases (the `automate-ui-tests` and `automate-api-tests` skills), not a full test suite.

| Folder | Stack | Run it from the repository root | More |
|---|---|---|---|
| `ui-ts/` | TypeScript, Playwright Test | `npm run ui:install` once, then `npm run test:ui` | [ui-ts/README.md](ui-ts/README.md) |
| `api-java/` | Java 21, Maven, JUnit 5, REST Assured, AssertJ | `npm run test:api` | [api-java/README.md](api-java/README.md) |

`npm run doctor` checks what each one needs on your machine (a browser, a JDK, Maven, the saved login) and says how to fix what's missing. The UI tests need a browser: set `PLAYWRIGHT_CHANNEL` to `chrome` or `msedge` to use one you have (PowerShell: `$env:PLAYWRIGHT_CHANNEL = "chrome"`), or install Playwright's own Chromium. Point either project at another environment with `TOOLSHOP_URL` or `TOOLSHOP_API_URL`.

A test that automates a test case is tagged with the case id (`@SHOPQA-12` in TypeScript, `@Tag("SHOPQA-12")` in Java), so a run can be traced back to the case and filtered by it.

## The rules Copilot follows here

Path-specific instruction files load only when Copilot works on a file that matches their `applyTo` pattern:

| Instruction file | Loads for | The rules that matter most |
|---|---|---|
| [java-tests.instructions.md](../.github/instructions/java-tests.instructions.md) | `automation/api-java/src/test/java/**/*.java` | no `Thread.sleep`, AssertJ with a description, no URLs or secrets in code, the TMS case id as a tag |
| [playwright-tests.instructions.md](../.github/instructions/playwright-tests.instructions.md) | `automation/ui-ts/specs/**/*.ts` and the Playwright config | role, label or test-id locators, web-first assertions, no `waitForTimeout`, no host in tests |
| [build-files.instructions.md](../.github/instructions/build-files.instructions.md) | `pom.xml`, `package.json`, lock files, Gradle files | no new or upgraded dependencies without a human, no versions looked up on the internet |

To use them in your own project, copy the files into your `.github/instructions/`, change the `applyTo` patterns to your folders, and rewrite the rules in your team's words. Copilot reads them as plain Markdown.
