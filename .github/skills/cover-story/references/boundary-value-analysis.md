# Boundary value analysis (BVA)

**Use for:** ordered values with limits — numeric ranges, amounts and thresholds, string lengths, counts and rate limits, dates and durations.

Defects cluster at edges: off-by-one errors, `<` written instead of `<=`, rounding, time-zone cut-offs.

## Procedure

1. **Find every boundary:** the minimum and maximum of each valid partition, plus every threshold where behaviour changes (free shipping *from* €50.00, the 6th request in an hour, the moment a link expires).
2. **Find the step:** the smallest meaningful increment — 1 for integers and characters, €0.01 for amounts, one second (or the system's precision) for time.
3. **Choose values:**
   - *2-value BVA* (default): the boundary and its nearest neighbour across it. For 1–99 → 0, 1, 99, 100.
   - *3-value BVA* (high-risk rules): both neighbours. For 1–99 → 0, 1, 2, 98, 99, 100.
4. **Is the boundary inclusive?** "Within 30 minutes", "up to 5 requests", "orders over €50" are ambiguous. If the requirement does not say, add an open question and keep the case, marking the expected result as pending the answer — do not guess.
5. Every value becomes a **step** of the case for that criterion, with its own expected result. Values outside the valid range are invalid-value steps; the case's `behavior` is `mixed` when it has both kinds.

## Worked example

Requirement: *"Usernames are 3–20 characters. An account is locked after 3 failed sign-ins within 15 minutes."*

| Rule | Values | Expected |
|---|---|---|
| Username length | 2 / 3 / 20 / 21 characters | rejected / accepted / accepted / rejected |
| Failed sign-ins | 2nd / 3rd failure | not locked / locked |
| Time window | 3rd failure 14:59 / 15:00 / 15:01 after the 1st | locked / **open question: inclusive?** / not locked |

Result: one case per criterion. The username case has four steps (2, 3, 20 and 21 characters); the lockout case has the failure-count and time-window values as its steps.

## Derived boundaries and other pitfalls

- **Boundaries on computed values.** "2 % cashback, at most €10.00 a month" → the cap starts at €500.00 of spending. Choose the step on the *computed* value: one cent of cashback is €0.50 of spending, so test €499.50 (cashback €9.99), €500.00 (€10.00) and €500.50 (capped at €10.00). €499.99 would round to €10.00 and prove nothing.
- **Rounding.** Test values whose result lands exactly on a half cent, e.g. 15 % of €0.10 = €0.015 → €0.02 with half-up rounding.
- **Unreachable boundaries.** If no available test data can reach a boundary (bookings "up to 365 days ahead" when the test calendar is loaded only 90 days out), say so in the analysis and ask for suitable data.
- **Dates and time:** month ends, 29 February, daylight-saving changes, midnight in the user's versus the server's time zone.
- **Lengths:** count characters, not bytes — put multi-byte characters (é, ї, emoji) at the maximum length.
