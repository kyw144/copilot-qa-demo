---
key: SCRUM-8
type: Task
summary: Seed staging with test accounts for QA and automation
status: To Do
priority: Medium
labels: [test-data, qa]
components: [Identity Service]
reporter: Marta Hnatiuk (QA Engineer)
sprint: Sprint 43
created: 2026-12-02T10:00:00Z
updated: 2026-12-02T10:00:00Z
---

Testers create their own accounts on staging, and the automated tests share one. Accounts drift (locked, wrong addresses, old orders) and runs interfere with each other.

## What's needed

- A seed script that resets staging to a known set of accounts on demand: one customer with an empty history, one with past orders and invoices, one locked account, and one admin.
- A separate customer account for the nightly automation, never used by hand.
- Credentials go to the team vault, never into the repository or this ticket.
- Document in the QA wiki how to run the seed and what each account is for.

## Done when

The seed runs from the CI job "staging-seed", and the automated suite uses its own account.
