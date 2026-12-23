---
name: automate-api-tests
description: Turns published test cases from the test management system into Java API tests with JUnit 5 and REST Assured, whoever wrote them. Finds the cases by id, Jira key, suite, or as the automation backlog (to be automated, api layer), finds the endpoints in the API's documentation and by calling them, writes the tests in automation/api-java, runs them with Maven, and reports what passed, what failed and whether a failure is the test or the product. Use when the user asks to automate test cases as API, backend, REST, JUnit or REST Assured tests, to turn a ticket's or a colleague's TMS cases into API tests, or to work through the API automation backlog.
---

# Automate test cases as Java API tests

The example to follow is `ProductSearchApiTest.java`, which a person wrote. No test in this repository comes from this skill, so ask the user to read what you write before they rely on it.

The user names published cases: TMS case ids, a Jira key, a suite, or the automation backlog. They get JUnit tests in `automation/api-java/src/test/java/`, a test run, and a short report.

All commands below run from the repository root. `npm run doctor` tells you, and the user, what is missing on this machine: run it first when anything below fails in a way you don't recognise.

## 1. Pick the cases from the TMS

Automation starts from published cases. The TMS holds every tester's cases, yours and your colleagues', so a case someone else wrote by hand is automated the same way as one designed here. Each test is tagged with its case's TMS id.

| The user names | Find the cases with |
|---|---|
| case ids (`SHOPQA-3`) | `qase_get` for each |
| a Jira key | [Find cases by Jira key](../cover-story/references/existing-coverage.md#find-cases-by-jira-key). Match the exact Qase tag, not the case title. |
| a suite | `qase_project_context` for its id, then `qase_list` with `filters: { "suite_id": <id>, "status": "actual" }` |
| "what's waiting for automation", the automation backlog | `qase_list` with `filters: { "automation": "to be automated", "layer": "api", "status": "actual" }` |

Use `limit: 100` and follow `next_offset` until it is `null`. Then `qase_get` every case you will automate: its steps as they are in the TMS are what you automate, even where a design file in this repository says otherwise, because a tester may have changed the case since.

- Automate the cases with layer `api` and automation `to be automated`, and `unit` cases whose rule an endpoint exposes. List what you skip and why: an `e2e` case belongs to `automate-ui-tests`, a `manual` case needs a person.
- A case marked `automated`: look for a test that already carries its tag (`@Tag("SHOPQA-3")`) in `automation/api-java/src/test/java/`. If there is one, don't write a second. If there is none, say that the TMS calls it automated but this repository has no test for it, and ask before writing one.
- A ticket whose design is in `test-design/<KEY>/` but has no `tms_id`s yet isn't published: don't automate from the file. Say that automation starts from published cases, and offer to publish it first (the `tms-publishing` skill; the design needs a person's approval before that).
- No case is left: write nothing, say why, and suggest the next step (the UI skill, or api-layer cases added to the design).

## 2. Find the endpoints

The API is at the base URL of `ToolshopConfig` (`TOOLSHOP_API_URL`, or the default there). Its documentation is at `<base URL>/api/documentation`. For each case, find the endpoint, its parameters and its response fields: in the documentation, otherwise by calling the endpoint once and reading the answer.

- **No endpoint exposes the case's rule:** skip the case ("not automated: no endpoint for <rule>"): don't test a rule through the wrong door.
- **The case names data the API doesn't have** (products, prices, fields from the case's preconditions): don't invent it. Check the rule on data the API returns, say so in the test's `@DisplayName` or a comment, and list it as an assumption. If the rule can't be checked without that data, skip the case and say so.
- Calls that change data (create, update, delete) only on an environment the user confirms is for testing.

## 3. Write the tests

Follow the Java test instructions (`.github/instructions/java-tests.instructions.md`), which load when you edit a test. In short:

- One test method per case, in the test class of its area (`ProductSearchApiTest` for search), or a new class next to it. `@DisplayName` is the case title, and `@Tag("SHOPQA-12")` names the TMS case.
- Each case step is a request and its assertions, arranged in the order of the case. Reuse the helpers that exist, such as `search(...)`.
- AssertJ with `.as("…")`; money as `BigDecimal`; no fixed waits; no URLs, accounts or tokens in the code.
- Use only what `pom.xml` already has. If a test needs another library, stop and ask.

## 4. Run and report

1. Run: `npm run test:api -- "-Dtest=<Class>"`.
2. When it can't run, don't change the test to make it run:
   - `java` or `mvn` not found, or a Java older than 21: the tests are written but "not run". Tell the user what `npm run doctor` says is missing and the command to run once it's installed. Don't install a JDK or Maven yourself.
   - A compilation error: that is a test bug. Fix it and run again.
   - Maven can't download dependencies (no network, a company repository): "not run"; say what Maven printed. Don't change repositories or versions in the pom.
   - The command is refused (by a hook, by the session's permissions, or because nobody can approve it): don't work around it. The tests are "not run".
3. **Every test fails at once, or the errors are connection errors, timeouts, a 429 or 5xx, or an empty product list:** the API didn't answer; Toolshop is a public demo that is sometimes slow or re-seeds its catalog. Run once more, and check the Toolshop line of `npm run doctor`. If it still fails, the tests are "not run: the API didn't answer". Never report that as a defect, and don't change a test because of it.
4. Otherwise a failure of a test that ran is one of two things. A test bug: fix it and run again. A product that answers differently from the case: never change the assertion to make it pass. Report the request, the expected and the actual answer as a possible defect, and offer to draft a Jira bug; post it only when the user agrees.
5. Report a table: case, test method, result, note. The result is what Maven said: `passed`, `failed: test bug fixed`, `failed: possible defect`, `not run` (say why, and give the command for the user to run), or `not automated` (say why). A call you made by hand is not a run: never write "passed" or "verified" for a test Maven didn't pass.
6. Offer to mark the cases whose tests passed as automated in the TMS: `qase_case_update` with `automation: "automated"` for each. It writes to the TMS the whole team shares, so the user is asked first. Only cases Maven passed.

## Boundaries

- Write only in `automation/api-java/src/test/java/`. `pom.xml` changes only when the user asks, under the build-file rules.
