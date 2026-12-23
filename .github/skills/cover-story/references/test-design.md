# Designing test cases

Goal: a small set of test cases that would catch the defects that matter, with the reasoning visible. The techniques decide **which values** to test. The cases are what a tester runs and reports on in the test management system, so keep them few, and make each one a test a person would recognise as real work: a walk through the product, not a list of lookups.

How to write the file (fields, ids, `action` entries) is in `.github/instructions/test-cases.instructions.md`. This page is about what goes into it.

## How many cases

**Never more cases than the ticket has acceptance criteria.** As a rule, write one case per criterion. On a follow-up story, count the cases you create or update; retired and kept entries don't count.

- Every value a technique picks (a boundary, a partition, a decision-table column, a state transition, a pairwise row) becomes a **step** of the case for that criterion. The step has its own action, its own `data` and its own expected result, so a failure still points at the exact value.
- Valid and invalid values of the same rule go into the same case, valid ones first. Each invalid value gets its own step with every other input valid, so one error can't hide another.
- A case may cover several criteria when one flow checks them together. That frees room for a criterion that really needs two cases, for example a main flow and a risky abuse path.
- Checks that no criterion asks for (injection, double submit, two tabs) become steps of the case they belong to, or an exploratory charter in the analysis. Never a case of their own.
- Keep a case to about 12 steps. If a rule needs more values, keep the ones that matter most and list the rest in the analysis.

## A case is a user's path through the product

A tester runs a case from start to end and reports one result. Write it the way a user gets there and uses the feature, so that a pass proves the feature works for a person, not only that each value gets the right answer.

- **Get there the way a user does.** The first steps build the state the criterion needs through the product: "Sign in, open My orders and select the order delivered 10 days ago". Preconditions are only what a tester prepares outside the product: an account, a code configured in the back office, data seeded by a script.
- **Expected results say what the ticket says.** Each one names the outcomes the ticket gives for that action (the message, the line that appears, the amount that changes) and what the ticket says must stay as it was ("the order total does not change"). Don't describe other parts of the screen the ticket is silent about, such as whether a subtotal line shows the amount before or after a discount, or which buttons get disabled. Don't borrow a message the ticket gives for a different rule: if it doesn't say what a rejection shows (a code in the wrong format, when only unknown codes have a message), that is an open question. If a step can't have an expected result without such a detail, it is an assumption (see *Assumptions* below), never a plain statement.
- **The technique's values come after the main path**, each building on the state the case has reached or saying where it starts.
- **Steps run in order on the same cart, account or session**, so what one step leaves behind (an applied code, an open dialog, a changed amount) changes what the next one sees. A step either builds on the previous one on purpose, or says where it starts: "On a new cart with no code applied, …".
- **Follow a consequence the ticket promises later in the flow** (the discount reaches the payment step, the order confirmation shows it). If the ticket is silent about what happens next, don't assert it: that is an open question.
- **Shape:** 1–3 steps to get there, 2–4 steps for the main path, then the variations. Most cases have 5–10 steps. A case with one or two steps is too small to run on its own: fold it into a case whose path passes the same spot, or give it the steps that get there.

## Pick the values

Do this for every rule, before you write any case. Each line below is the core of a technique; its reference page has the full procedure and a worked example, and you should open it when a rule is more than a single limit or list.

| What the ticket has | Steps to write | Technique |
|---|---|---|
| **A limit**: a minimum, maximum, cap, floor, length, count, date or time window | one step **on** the limit and one step **just across** it, using the smallest step of that value: 1 character, €0.01, 1 second, 1 item. For a limit on a computed amount (a discount cap, a fee threshold), pick inputs that land the *computed* amount on the limit and one cent below it. If the ticket doesn't say whether the limit itself is in or out, that is an open question | [boundary-value-analysis.md](boundary-value-analysis.md) |
| **A set of inputs treated the same way** (formats, categories) | one representative from the middle of each valid and each invalid group. Letter case, surrounding spaces and empty input are groups of their own when the ticket mentions them | [equivalence-partitioning.md](equivalence-partitioning.md) |
| **Conditions that combine** into different outcomes | a decision table; one step per column that is left after merging the ones with the same outcome | [decision-table.md](decision-table.md) |
| **A lifecycle** (orders, tokens, sessions, statuses) | each allowed transition once, chained into a few realistic paths, plus the risky forbidden ones (twice, after expiry, after cancel) | [state-transition.md](state-transition.md) |
| **Several independent settings** (country × delivery × payment) | a pairwise set: every pair of values appears in at least one step | [pairwise.md](pairwise.md) |
| **A choice offered to the user** (a confirmation, OK and Cancel) | one step per answer. An answer whose outcome the ticket doesn't give is an open question, and the case lists the outcome it assumes | — |
| **Error codes, status codes or endpoints** in the technical notes | each one in the expected result of the case for its rule ("rejected with … ; the API answers 422 with `errorCode` …") | — |
| **A rule stated in a comment** (a product owner's new criterion, a developer's note on how a value is computed) | steps whose data tells the right reading from the wrong one: if free shipping counts the total after discounts, an order that crosses the threshold before the discount but not after it | — |
| **Anything** | add the typical failures that fit: abuse and security, accessibility, double submit, refresh and back button, rounding | [checklists.md](checklists.md) |

**Data the ticket fixes and data you choose.** The ticket fixes its own data: the codes, accounts, limits and records it lists. You choose everything a tester sets up freely, such as which products go into the cart and how many, and you choose it so that it lands exactly on the limits above. Only a limit that none of the ticket's fixed data can reach (a 365-day limit when the oldest listed account is 90 days old) is an open question instead of a step.

## Assumptions

Sometimes a step needs something the ticket doesn't give to have an expected result at all: a shipping fee, what Cancel does, how a line looks after a change. Then:

1. the analysis lists the assumption and pairs it with an open question;
2. the case lists it in `assumptions`, one short line with the question's number: `- Shipping is a flat €4.99 (open question 2)`.

Publishing carries that line into the TMS case, so a tester who sees the step fail knows the value was a guess and not a requirement.

An assumption gives a value to something that exists: the shop charges some shipping fee, and Cancel does something. It never creates what the ticket doesn't have. If a rule can only be reached with a record, a role or a status the ticket doesn't list, don't make it up: leave the step out, keep the open question, and say in the analysis that the rule is untested until it is answered. A reviewer who asks for such a step gets the same answer.

## Writing good cases

- The title states the rule the case proves: "Code length must be 6–12 characters", "Expired and unknown codes are rejected and the total stays unchanged". Never "Verify discount code".
- Concrete steps: real values in `data`, exact UI texts and messages from the ticket in quotes.
- Observable expected results: "Order total shows €36.00", never "works correctly" or "as expected".
- Amounts are computed, not estimated: item prices add up to the subtotal, a discount follows from its rule and the rounding the ticket states, and the total is what the ticket says it is made of. A testable state needs a possible cart (no checkout with an empty one). One wrong number makes a correct product fail the test.
- Pick the lowest layer that can check the rule (`unit` → `api` → `e2e`) and say so in `layer`; use `e2e` when the UI itself is under test.
- For bugs: the first steps reproduce the original report exactly; the next steps try the neighbouring inputs the fix could have broken.

## Priority

| Priority | Use for |
|---|---|
| critical | money, security, privacy, data loss, legal or accessibility obligations — a failure blocks the release |
| high | the main flow of an acceptance criterion, the most common user path |
| medium | alternative flows, most error handling, less common inputs |
| low | cosmetic issues, rare combinations |

A case's priority is the priority of its riskiest step.

## Check before you show it

Go through this list item by item and fix what fails:

1. No more `new` and `update` cases than acceptance criteria, and every criterion has a case.
2. Every criterion that describes a success has a step with valid values; every rule that can fail has a step with an invalid value.
3. Every limit in the ticket has a step on it and a step just across it, or an open question saying why it can't be reached with the ticket's data.
4. Every choice offered to the user has a step per answer, and every error code, status code and message the ticket quotes appears in an expected result.
5. Every rule from a comment has a step whose data would fail if the rule were read the other way.
6. Every expected result says only what the ticket says, or what the case lists in its `assumptions`. Every guessed value is in `assumptions`.
7. Every amount, recomputed from the data the step states, is right.
8. Every case starts with the steps that get there, and has three steps or more.
9. A tester could follow every case from its preconditions to its last step without asking anyone.
