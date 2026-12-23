---
key: SCRUM-7
type: Bug
summary: Sorting by "Name (Z - A)" puts lowercase product names at the end
status: To Do
priority: Low
severity: Minor
labels: [catalog]
components: [Web Catalog]
reporter: Marta Hnatiuk (QA Engineer)
assignee: Marta Hnatiuk (QA Engineer)
environment: Staging 2026.12.03-rc2 — Firefox 133 on Windows 11
affectsVersions: ["2026.12"]
created: 2026-12-04T11:30:00Z
updated: 2026-12-04T11:30:00Z
---

## Steps to reproduce

1. Open the product list.
2. Choose "Name (Z - A)" in the sort drop-down.

## Expected result

Products are sorted by name in descending order, ignoring case.

## Actual result

Names that start with a capital letter are sorted Z to A first, and the few that start with a lowercase letter (for example "mini drill bits set") come after them. "Name (A - Z)" has the mirror problem: lowercase names come first.

## Notes

Price sorting is not affected.
