# <KEY> — <summary>: test analysis

| | |
|---|---|
| Ticket | <KEY> (<type>, <status>, priority <priority>) |
| Ticket last updated | <updated timestamp> |
| Analysed by | GitHub Copilot (<model>) for <user> |
| Verdict | Ready / Ready with questions / Not ready |

## Summary

Two or three sentences: what the feature or fix does, for whom, and what matters most to test.

## Sources

| Source | Read |
|---|---|
| Ticket and comments | yes, <n> comments |
| Subtasks | <keys>, or none |
| Linked tickets and parent epic | <keys>, or none |
| Development work (pull requests, commits) | <what you read>, or "no tool shows it in this workspace" |

## Acceptance criteria

| ID | Criterion | Source |
|---|---|---|
| AC-1 | … | description |
| AC-10 | … | comment by <author>, <date> |

## Existing coverage

Test cases already in the TMS for this ticket, its linked tickets or the target suite, and what this design does with them. Write "None found" if there are none.

| TMS case | Title | From ticket | Decision | Why |
|---|---|---|---|---|
| SHOPQA-14 | … | SCRUM-12 | update / retire / keep | the ticket's words |

## Business rules and test data

Rules, limits, formats and exact messages from the ticket. Reuse the ticket's test data tables.

## Test approach

| Rule / area | Technique | Why |
|---|---|---|
| Code length 6–12 | Boundary value analysis | length limits |

Out of scope for this design: …

## Risks

| Risk | Impact | Likelihood | Covered by |
|---|---|---|---|
| … | high | medium | <KEY>-TC-03, <KEY>-TC-04 |

## Open questions

1. … *(affects <KEY>-TC-07)*

## Assumptions

What the cases take for granted until a question is answered. Write "None" if there are none.

- … *(see open question 1)*
