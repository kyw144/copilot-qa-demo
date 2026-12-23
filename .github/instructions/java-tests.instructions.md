---
name: Java API tests
description: Coding rules for the JUnit 5 + REST Assured tests in automation/api-java
applyTo: "automation/api-java/src/test/java/**/*.java"
---

# Writing Java API tests

The stack is JUnit 5, REST Assured and AssertJ, as pinned in `automation/api-java/pom.xml`. Use what is there. If a test seems to need another library, stop and ask; don't add it (the build-file rules apply).

## Waiting

- **Never `Thread.sleep`, and no other fixed pause or home-made wait loop:** no `TimeUnit.SECONDS.sleep`, `LockSupport.parkNanos`, `Object.wait` with a timeout, or `while` loop that retries until a deadline. A fixed pause is either too short (flaky) or too long (slow), and a hand-written loop is the same pause with more code to maintain.
- To wait for something asynchronous, poll for the condition with Awaitility: `await().atMost(Duration.ofSeconds(10)).untilAsserted(() -> …)`. It isn't in the pom yet, so stop before writing the wait: say what the test waits for, and ask whether to add Awaitility and which version the artifact repository provides.
- Asked to "wait a bit", ask what the test should wait for. A slow response is usually better handled by a longer request timeout than by a pause.

## Assertions

- AssertJ, with `.as("…")` saying what is checked: `assertThat(total).as("order total after the discount").isEqualByComparingTo("36.00")`.
- Check the status code and the fields the test case expects. Don't compare whole JSON bodies, and don't assert on values that change between runs (ids, timestamps).
- Money is `BigDecimal` compared with `isEqualByComparingTo`, never `double` with `==`.

## Data and configuration

- No URLs, accounts, passwords or tokens in test code. They come from `ToolshopConfig` (environment variables or system properties), and secrets never get default values.
- Each test creates or picks its own data and doesn't depend on another test or on the order tests run in. No mutable `static` state shared between tests.

## Structure and names

- One behaviour per test. The method name states it (`searchReturnsOnlyMatchingProducts`), and `@DisplayName` says it as a sentence.
- Arrange, act, assert, in that order. Put repeated request code in a private helper, like `search(...)` in `ProductSearchApiTest`.
- When a test automates a case from the test management system, tag it with the case id: `@Tag("SHOPQA-12")`. Don't tag a new test `@Tag("smoke")` unless asked: the team decides which tests are smoke.

## Running

From the repository root: `npm run test:api`. One class: `npm run test:api -- "-Dtest=ProductSearchApiTest"`. Another environment: set `TOOLSHOP_API_URL`. If `java` or `mvn` is missing, say that the tests were written but not run, and point the user at `npm run doctor`.
