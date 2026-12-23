# SCRUM-7 — Sorting by "Name (Z - A)" puts lowercase product names at the end: test analysis

| | |
|---|---|
| Ticket | SCRUM-7 (Bug, To Do, priority Low) |
| Ticket last updated | 2026-12-04T11:30:00Z |
| Analysed by | GitHub Copilot (DeepSeek V4 Pro) |
| Verdict | Ready with questions |

## Summary

The product list sorts names case-sensitively: "Name (Z - A)" lists capitalized names Z→A first and pushes lowercase names like "mini drill bits set" to the end, and "Name (A - Z)" mirrors it. The fix must sort by name ignoring case in both directions, leaving price sorting untouched. What matters most to test is that a lowercase first letter no longer changes a product's place.

## Sources

| Source | Read |
|---|---|
| Ticket and comments | yes, 0 comments |
| Subtasks | none |
| Linked tickets and parent epic | none |
| Development work (pull requests, commits) | no tool shows it in this workspace |

## Acceptance criteria

| ID | Criterion | Source |
|---|---|---|
| AC-1 | Choosing "Name (Z - A)" sorts products by name in descending order, ignoring case | description (expected result) |
| AC-2 | Choosing "Name (A - Z)" sorts products by name in ascending order, ignoring case | description (actual result, the mirror problem) |
| AC-3 | Price sorting is not affected | description (notes) |

## Existing coverage

None found: the SHOPQA project has no suites or test cases yet.

## Business rules and test data

- "Ignoring case" means a name's first letter decides its place regardless of whether it is upper- or lower-case: "mini drill bits set" sorts under M, between "Wrench" and "Drill" when descending, not after every capitalized name.
- Sort options named in the ticket: "Name (Z - A)", "Name (A - Z)".
- Test data (one seeded catalog serves all cases): "Wrench" €12.00, "Drill" €39.00, "mini drill bits set" €5.00, "apple peeler" €20.00.
  - Descending, ignoring case: Wrench, mini drill bits set, Drill, apple peeler.
  - Ascending, ignoring case: apple peeler, Drill, mini drill bits set, Wrench.
  - Price low→high: mini drill bits set, Wrench, apple peeler, Drill.
  - Price high→low: Drill, apple peeler, Wrench, mini drill bits set.

## Test approach

| Rule / area | Technique | Why |
|---|---|---|
| Case-insensitive name ordering, both directions | equivalence-partitioning | capitalized-first-letter and lowercase-first-letter names are the two partitions the bug wrongly separates |
| Price sorting unchanged | checklist (regression) | the fix to name sorting must not change price ordering |

Out of scope for this design: locale/non-ASCII collation, filtering, pagination, and every other sort field.

## Risks

| Risk | Impact | Likelihood | Covered by |
|---|---|---|---|
| Users miss or misread products when browsing | medium | high | SCRUM-7-TC-01, SCRUM-7-TC-02 |
| The name-sort fix regresses price sorting | medium | low | SCRUM-7-TC-03 |

## Open questions

1. When two product names differ only in letter case (e.g. "Apple" and "apple"), which comes first under a case-insensitive sort? The ticket only says "ignoring case". *(does not affect a current case — the test data avoids ties)*
2. The ticket names no price-sort option labels and only says "Price sorting is not affected". Which options exist, and does "not affected" mean products stay ordered by price? *(affects SCRUM-7-TC-03)*

## Assumptions

- The price sort options are labelled "Price (low to high)" and "Price (high to low)", and "not affected" means products stay ordered by price *(see open question 2)*.
