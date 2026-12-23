---
key: SCRUM-10
type: Task
summary: Run the API smoke tests in the nightly CI pipeline
status: In Progress
priority: Medium
labels: [automation, ci, qa]
components: [QA Automation]
reporter: Marta Hnatiuk (QA Engineer)
assignee: Marta Hnatiuk (QA Engineer)
sprint: Sprint 42
created: 2026-11-26T09:00:00Z
updated: 2026-12-03T18:30:00Z
comments:
  - author: Marta Hnatiuk (QA Engineer)
    created: 2026-12-03T18:30:00Z
    body: |
      The job runs and the tests pass locally. In CI the product search test times out on the first request after a cold start; looking into a longer timeout for that call rather than a retry.
---

The Java API tests (JUnit 5, REST Assured) only run on testers' machines. They should run every night against staging, after the staging deploy.

## What's needed

- A nightly CI job that builds the `api-java` project with Maven and runs the tests tagged `smoke`.
- Base URL and the automation account (see SCRUM-8) come from CI variables.
- The JUnit report is published on the pipeline page; a failure notifies the QA channel.

## Done when

Three nights in a row ran green, or every failure was a real defect.
