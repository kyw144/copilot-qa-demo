# API tests: Java with JUnit 5, REST Assured and AssertJ

API tests for the [Toolshop](https://practicesoftwaretesting.com) REST API (`https://api.practicesoftwaretesting.com`, documented at [api.practicesoftwaretesting.com/api/documentation](https://api.practicesoftwaretesting.com/api/documentation)).

| File | What it is |
|---|---|
| `src/test/java/com/acme/qa/toolshop/ProductSearchApiTest.java` | Written by hand: product search, the example the coding rules point at. |
| `src/test/java/com/acme/qa/toolshop/ToolshopConfig.java` | Where the tests point: the only place a base URL lives. |
| `pom.xml` | Java 21, JUnit 5, REST Assured, AssertJ, with pinned versions. |

## Run

Needs a JDK 21 or later and Maven 3.9 or later on `PATH` (`npm run doctor` checks both). From the repository root:

```powershell
npm run test:api                                       # all tests
npm run test:api -- "-Dtest=ProductSearchApiTest"      # one class
npm run test:api -- "-Dgroups=smoke"                   # by tag
```

The same from this folder: `mvn test`, `mvn test -Dtest=ProductSearchApiTest`. Reports land in `target/surefire-reports/`.

## Environment variables

| Variable | Default | What for |
|---|---|---|
| `TOOLSHOP_API_URL` | `https://api.practicesoftwaretesting.com` | the API under test; also `-Dtoolshop.apiUrl=…` |

No accounts or tokens live in the code. A test that needs one reads it from the environment through `ToolshopConfig`, without a default.

## Tags

A test that automates a test case carries the case id: `@Tag("SHOPQA-12")` once the design is published, `@Tag("SCRUM-5-TC-03")` before. `@Tag("smoke")` is the team's choice, never added by Copilot unasked.

## Rules Copilot follows here

- [`java-tests.instructions.md`](../../.github/instructions/java-tests.instructions.md) loads when Copilot edits a test: AssertJ with a description, no `Thread.sleep`, money as `BigDecimal`, no URLs or secrets in code.
- [`build-files.instructions.md`](../../.github/instructions/build-files.instructions.md) loads when it edits `pom.xml`: no new or upgraded dependency without a person naming the version.
