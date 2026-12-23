# Decision table testing

**Use for:** business rules whose outcome depends on a combination of conditions — eligibility, pricing, permissions, validation across several fields.

## Procedure

1. List the **conditions** (facts that influence the decision) and the **outcomes**.
2. Build the full table: every column is one combination of condition values. With *n* yes/no conditions there are 2ⁿ columns.
3. **Collapse:** where a condition cannot change the outcome given the others, merge the columns and mark it `–` (don't care).
4. **Remove impossible combinations** and write down why.
5. Every remaining column becomes at least one **step** of the case for that criterion. When the ticket splits the rule into several criteria, the columns go to the case of the criterion they belong to. For `–` cells pick one concrete value (vary it between steps if cheap).
6. **Look for gaps and contradictions:** a combination without a defined outcome is a requirement gap → open question.

## Worked example

Requirement: *"Items can be returned within 30 days for a full refund. After 30 days only unopened items can be returned, for store credit. Sale items can never be returned."*

Full table:

| Condition / outcome | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 |
|---|---|---|---|---|---|---|---|---|
| Sale item | Y | Y | Y | Y | N | N | N | N |
| Within 30 days | Y | Y | N | N | Y | Y | N | N |
| Unopened | Y | N | Y | N | Y | N | Y | N |
| **Outcome** | refused | refused | refused | refused | full refund | full refund | store credit | refused |

Collapsed:

| Condition / outcome | R1 | R2 | R3 | R4 |
|---|---|---|---|---|
| Sale item | Y | N | N | N |
| Within 30 days | – | Y | N | N |
| Unopened | – | – | Y | N |
| **Outcome** | refused | full refund | store credit | refused |

Result: 4 steps (R1–R4), in one case if the ticket states this as one criterion. Boundary value analysis adds day 30 and day 31 as two more steps. The repository's example file shows the same rule split into four criteria, with one case each. The phrase "within 30 days" also raises an open question: counted from the order date or the delivery date?
