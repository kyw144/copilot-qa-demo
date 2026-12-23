# Copilot CLI Session

> [!NOTE]
> - **Session ID:** `d5585356-2ddb-4299-a8af-1850f93dba93`  
> - **Started:** 12/8/2026, 8:04:51 AM  
> - **Duration:** 6m 7s  
> - **Exported:** 12/8/2026, 8:10:58 AM  

---

<sub>2s</sub>

### Warning

MCP servers: 3 still pending (playwright, playwright-auth, tms). Open /mcp for details.

---

<sub>2s</sub>

### User

Cover SCRUM-7 with test cases.

---

<sub>10s</sub>

### `skill`

**cover-story**

<details>
<summary>Arguments</summary>

```json
{
  "skill": "cover-story"
}
```

</details>

```
Skill "cover-story" loaded successfully. Follow the instructions in the skill context.
```


---

<sub>21s</sub>

### `view`

**view the file at C:\\Users\\you\\copilot\_demo\\.github\\skills\\cover-story\\references\\analysis.md.**

`C:\Users\you\copilot_demo\.github\skills\cover-story\references\analysis.md`

<details>
<summary>38 lines</summary>

```
# Analysing a ticket

The analysis is the foundation of the test design: if it is wrong or incomplete, every test case built on it is too. Be thorough, quote the ticket, and never invent requirements.

## 1. Read everything the ticket has

| Source | How | Why |
|---|---|---|
| The ticket | `getJiraIssue` with `fields: ["*all"]` | description, status, links, parent, attachments, custom fields |
| Its comments | `listJiraIssueComments`, **always** | `getJiraIssue` has no comment bodies. Product owners add or change criteria in comments; developers explain how a rule is computed, the fix and its side effects |
| Its subtasks | `searchJiraIssuesUsingJql` with `parent = <KEY>` | a subtask often holds a rule or an edge case the story doesn't repeat (an API change, a migration, a message text) |
| Linked tickets and the parent epic | `getJiraIssue` on each, once; don't go further than one level | context, and the tickets whose test cases this one may change |
| Development work (pull requests, branches, commits) | only if a tool offers it: Jira development information, or a GitHub/GitLab MCP server | what changed in the code shows where to test harder. Never a requirement |

- The real Atlassian server requires `cloudId`: get it once from `getAccessibleAtlassianResources`. The mock accepts calls without it.
- **Say what you couldn't read.** The analysis lists each source above as read, empty, or not available ("Pull requests: no tool shows them in this workspace"), so a reader knows what the coverage was not based on.

## 2. Find existing coverage

Follow [existing-coverage.md](existing-coverage.md): what the test management system already has for this ticket, its links and its parent, and for each case whether this ticket updates, retires or keeps it.

## 3. Extract

- **Acceptance criteria:** number them AC-1…AC-n in the order of the description. A criterion agreed in a comment or a subtask is a requirement: add it as AC-(n+1)… with its source (author or key, and date).
- **Bugs:** the expected result becomes AC-1; the fix described in comments and the side effects it mentions become further criteria (e.g. "negative quantities are no longer accepted").
- **Business rules and test data:** tables, limits, formats, messages (quoted exactly), out-of-scope items. A developer's note on how a rule is computed (what counts towards a limit, what is left out) is a business rule too: quote it here, with author and date.
- **Technical notes:** endpoints, status codes and error codes. They go into expected results, and they allow cheaper API-level checks.
- **Context:** actors and roles, entry points, states, integrations (email, payment), non-functional requirements (security, accessibility, performance).
- **User journeys:** how a user gets to the feature and what they do before and after it (browse → cart → checkout → pay). The test cases start from these paths, so name them.

## 4. Assess testability

Turn every hit of this list into an open question:

- vague words without a measure: *fast, relevant, user-friendly, handle, etc.*;
- limits without inclusive/exclusive (*within 30 minutes*, *up to 5*);
- missing error behaviour, messages, roles or permissions;
- a choice offered to the user (a confirmation, Cancel) with only one of its answers described;
- contradictions between description, comments, subtasks and technical notes;
- rules that the ticket's own data cannot reach (e.g. a floor no listed code can hit);
- missing non-functional requirements for risky areas (accounts, payments, personal data).

Verdict:

- **Ready**: test cases can be designed now.
- **Ready with questions**: design the cases. Where a case has to assume an answer to have an expected result, the analysis lists the assumption and the case names it in its `assumptions`.
- **Not ready**: the criteria can't be tested as written (no measure, no expected behaviour). Design no cases. Propose measurable acceptance criteria and 2–4 exploratory test charters instead.

## 5. Risks

List the top risks (impact × likelihood): money, security and privacy, data integrity, legal and accessibility obligations, high-traffic paths. Say which cases or checks address each one.

## 6. Write the analysis

Write `test-design/<KEY>/analysis.md` from [../assets/analysis-template.md](../assets/analysis-template.md), every section in its order. Label every assumption as an assumption and pair it with an open question ("see open question 2"). Once the cases exist, each open question names the cases it affects by id ("affects <KEY>-TC-03").
```

</details>


---

<sub>21s</sub>

### `view`

**view the file at C:\\Users\\you\\copilot\_demo\\.github\\skills\\cover-story\\references\\existing-coverage.md.**

`C:\Users\you\copilot_demo\.github\skills\cover-story\references\existing-coverage.md`

<details>
<summary>17 lines</summary>

```
# Existing coverage in the test management system

A new ticket usually touches behaviour that older tickets already have test cases for. Those cases get updated or retired, not duplicated. Look before you design.

## Find the cases

Traceability runs both ways: a published case names its source ticket in its description (`Source: <KEY>-TC-nn …`) and carries the ticket key as a tag, and the Jira ticket has a comment listing the published case ids.

1. `qase_project_context` with the project code (`SHOPQA`): the suite tree. Pick the suite these cases belong in; it may already exist.
2. For the ticket itself, each linked issue, each subtask and the parent: `qase_list` with `entity: "case"` and `filters: { "search": "<KEY>" }`. Also list the target suite (`filters: { "suite_id": <id> }`), because a search may only match titles on a real TMS. Add `"status": "actual"` to the filters so retired (deprecated) cases stay out, use `limit: 100`, and follow `next_offset` until it is `null`.
3. `qase_get` each case that could be affected, to read its steps. Keep the `updated_at` it returns: an `update` or `retire` entry records it as `tms_updated_at`.

If the TMS tools are not available, stop: without them you can't tell what already exists, and a second set of cases for the same behaviour is worse than none.

## Decide, from what the ticket says

| Decision | When |
|---|---|
| **update** | the ticket changes the behaviour the case checks, or adds a variant of it: the same control, message or flow in a new state (Remove on an inactive code, an announcement for a new notice). The variant becomes a step of that case, not a new case beside it |
| **retire** | the ticket removes everything the case checks. If one of its steps still holds, it's an `update` instead, or that step moves into the case that takes its place |
| **keep** | the case still holds as it is, and its steps check one of this ticket's criteria as the ticket words it: the same rule, the same values or messages |
| leave out | unrelated cases |

An overlap you aren't sure about is an open question, not a decision: list the case under *Existing coverage* in the analysis with "unclear" and the question, and give it no entry in `test-cases.yaml`. A case that only touches the same feature (another way to apply a code, an older flow) is such an overlap, not a `keep`: claiming it covers a criterion would hide a gap.

The decisions become `update`, `retire` and `keep` entries in `test-cases.yaml`, in the format of `.github/instructions/test-cases.instructions.md`, and the table under *Existing coverage* in the analysis says why for each. Everything else the ticket needs is `new`.
```

</details>


---

<sub>21s</sub>

### `view`

**view the file at C:\\Users\\you\\copilot\_demo\\.github\\skills\\cover-story\\assets\\analysis-template.md.**

`C:\Users\you\copilot_demo\.github\skills\cover-story\assets\analysis-template.md`

```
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

```


---

<sub>21s</sub>

### `jira-getJiraIssue`

<details>
<summary>Arguments</summary>

```json
{
  "issueIdOrKey": "SCRUM-7"
}
```

</details>

```
{"id":"10007","key":"SCRUM-7","self":"https://jira.acme-shop.test/rest/api/3/issue/10007","fields":{"summary":"Sorting by \"Name (Z - A)\" puts lowercase product names at the end","issuetype":{"name":"Bug","subtask":false},"project":{"key":"SCRUM","name":"Acme Shop Web"},"status":{"name":"To Do","statusCategory":{"name":"To Do"}},"priority":{"name":"Low"},"labels":["catalog"],"components":[{"name":"Web Catalog"}],"reporter":{"displayName":"Marta Hnatiuk (QA Engineer)"},"assignee":{"displayName":"Marta Hnatiuk (QA Engineer)"},"parent":null,"fixVersions":[],"versions":[{"name":"2026.12"}],"environment":"Staging 2026.12.03-rc2 — Firefox 133 on Windows 11","created":"2026-12-04T11:30:00Z","updated":"2026-12-04T11:30:00Z","description":"## Steps to reproduce\n\n1. Open the product list.\n2. Choose \"Name (Z - A)\" in the sort drop-down.\n\n## Expected result\n\nProducts are sorted by name in descending order, ignoring case.\n\n## Actual result\n\nNames that start with a capital letter are sorted Z to A first, and the few that start with a lowercase letter (for example \"mini drill bits set\") come after them. \"Name (A - Z)\" has the mirror problem: lowercase names come first.\n\n## Notes\n\nPrice sorting is not affected.","issuelinks":[],"attachment":[],"comment":{"total":0,"note":"Comment bodies are not included; call listJiraIssueComments."},"customfield_10016":null,"customfield_10020":null,"customfield_10050":{"value":"Minor"}},"names":{"customfield_10016":"Story Points","customfield_10020":"Sprint","customfield_10050":"Severity"}}
```


---

<sub>33s</sub>

### `jira-listJiraIssueComments`

<details>
<summary>Arguments</summary>

```json
{
  "issueIdOrKey": "SCRUM-7"
}
```

</details>

```
{"issueKey":"SCRUM-7","startAt":0,"maxResults":50,"total":0,"isLast":true,"comments":[]}
```


---

<sub>33s</sub>

### `jira-searchJiraIssuesUsingJql`

<details>
<summary>Arguments</summary>

```json
{
  "jql": "parent = SCRUM-7"
}
```

</details>

```
{"startAt":0,"maxResults":50,"total":0,"isLast":true,"issues":[],"nextPageToken":null}
```


---

<sub>33s</sub>

### `tms-qase_project_context`

<details>
<summary>Arguments</summary>

```json
{
  "code": "SHOPQA"
}
```

</details>

```
{"project":{"title":"SHOPQA","code":"SHOPQA","counts":{"cases":0,"suites":0,"milestones":0,"runs":{"total":0,"active":0},"defects":{"total":0,"open":0}}},"suites":{"total":0,"filtered":0,"count":0,"entities":[]},"milestones":{"total":0,"filtered":0,"count":0,"entities":[]},"environments":{"total":0,"filtered":0,"count":0,"entities":[]},"custom_fields":{"total":0,"entities":[]},"users":{"total":1,"filtered":1,"count":1,"entities":[{"id":1,"name":"[user name]","email":"user@example.com","title":"Automation Engineer","status":1}]},"coverage":{"suites":{"total":0,"loaded":0,"truncated":false},"milestones":{"total":0,"loaded":0,"truncated":false},"environments":{"total":0,"loaded":0,"truncated":false},"custom_fields":{"total":0,"loaded":0,"truncated":false},"users":{"total":1,"loaded":1,"truncated":false}}}
```


---

<sub>33s</sub>

### `tms-qase_list`

<details>
<summary>Arguments</summary>

```json
{
  "entity": "case",
  "code": "SHOPQA",
  "filters": {
    "search": "SCRUM-7"
  },
  "limit": 100
}
```

</details>

```
{"entity":"case","total":0,"count":0,"offset":0,"order":"newest","next_offset":null,"items":[]}
```


---

<sub>59s</sub>

### `powershell`

**Initialize test-design folder for SCRUM-7**

<details>
<summary>Arguments</summary>

```json
{
  "command": "npm run design:init -- SCRUM-7",
  "description": "Initialize test-design folder for SCRUM-7"
}
```

</details>

<details>
<summary>5 lines</summary>

```
> copilot-qa-demo@0.1.0 design:init
> node scripts/init-design.ts SCRUM-7

Created test-design/SCRUM-7/
Write test-design/SCRUM-7/analysis.md and test-design/SCRUM-7/test-cases.yaml into it.
<shellId: 0 completed with exit code 0>
```

</details>


---

<sub>58s</sub>

### `view`

**view the file at C:\\Users\\you\\copilot\_demo\\.github\\skills\\cover-story\\references\\test-design.md.**

`C:\Users\you\copilot_demo\.github\skills\cover-story\references\test-design.md`

<details>
<summary>64 lines</summary>

```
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
```

</details>


---

<sub>58s</sub>

### `view`

**view the file at C:\\Users\\you\\copilot\_demo\\.github\\skills\\cover-story\\assets\\example-test-cases.yaml.**

`C:\Users\you\copilot_demo\.github\skills\cover-story\assets\example-test-cases.yaml`

<details>
<summary>127 lines</summary>

```
# yaml-language-server: $schema=../../../../schemas/test-cases.schema.json
# A small, complete example of the repository's test-case format.
# Ticket RET-12 is fictional and unrelated to the demo tickets. Besides the criteria below, its description
# names the "My orders" and "My returns" pages, the "Return an item" button, the statuses "Delivered" and
# "Awaiting item", the refund and store-credit offers and both refusal messages quoted in the steps.
# One case per acceptance criterion. Each case starts the way a user gets to the feature, its expected
# results say what the ticket says, and the boundary and decision-table values are its later steps.
ticket: RET-12
title: Return an item for a refund or store credit
status: draft
suite: Orders/Returns
designed_by: GitHub Copilot (example)
reviewed_by: null
ticket_updated: 2026-10-02T09:00:00Z
techniques: [decision-table, boundary-value-analysis, error-guessing]

acceptance_criteria:
  - id: AC-1
    text: Non-sale items returned up to and including day 30 after delivery get a full refund.
  - id: AC-2
    text: Unopened non-sale items returned after day 30 get store credit.
  - id: AC-3
    text: Opened items returned after day 30, and sale items at any time, are refused.
  - id: AC-4
    text: The 30 days are counted from the delivery date, not the order date.
    source: comment by the product owner, 2026-10-01

cases:
  - id: RET-12-TC-01
    title: Non-sale items returned up to day 30 after delivery get a full refund
    objective: The refund rule holds inside the window and on its last day.
    type: functional
    behavior: positive
    layer: e2e
    priority: high
    technique: boundary-value-analysis
    covers: [AC-1]
    preconditions:
      - A customer account with two delivered orders, each with an opened non-sale jacket (€80.00), delivered 10 and exactly 30 days ago
    steps:
      - action: Sign in, open "My orders" and select the order delivered 10 days ago
        expected: The order shows status "Delivered", its delivery date, and a "Return an item" button next to the jacket
      - action: Start a return for the jacket with the reason "Doesn't fit"
        data: days since delivery = 10
        expected: The return summary offers "Full refund €80.00" to the original payment method
      - action: Confirm the return
        expected: A confirmation shows the return number; the order lists the jacket with status "Awaiting item"
      - action: Open "My returns"
        expected: The new return is listed with status "Awaiting item", refund method "Original payment" and amount €80.00
      - action: Go back to "My orders", select the order delivered exactly 30 days ago and start a return for the jacket
        data: days since delivery = 30
        expected: The return summary offers "Full refund €80.00"; the last day of the window still counts
    tags: [returns, smoke]
    automation: candidate
    tms_id: null

  - id: RET-12-TC-02
    title: Unopened non-sale items returned after day 30 get store credit
    objective: Store credit replaces the refund from day 31 for sealed items.
    type: functional
    behavior: positive
    layer: api
    priority: high
    technique: decision-table
    covers: [AC-2]
    preconditions:
      - A customer account with two delivered orders, each with a sealed non-sale jacket (€80.00), delivered exactly 31 and 45 days ago
    steps:
      - action: Start a return for the jacket delivered exactly 31 days ago and confirm that it is unopened
        data: days since delivery = 31
        expected: The return summary offers "Store credit €80.00" and no refund to the original payment
      - action: Confirm the return
        expected: The return is created with status "Awaiting item" and refund method "Store credit"
      - action: Start a return for the jacket delivered 45 days ago and confirm that it is unopened
        data: days since delivery = 45
        expected: The return summary offers "Store credit €80.00" and no refund to the original payment
    tags: [returns]
    automation: candidate
    tms_id: null

  - id: RET-12-TC-03
    title: Opened items after day 30 and sale items at any time are refused
    objective: Each refusal reason shows its own message and creates no return.
    type: functional
    behavior: negative
    layer: api
    priority: high
    technique: decision-table
    covers: [AC-3]
    preconditions:
      - A non-sale jacket (€80.00) delivered exactly 31 days ago, packaging opened
      - A sale T-shirt (€9.00) delivered 2 days ago, still sealed
    steps:
      - action: Start a return for the opened jacket
        data: days since delivery = 31, opened
        expected: The return is refused with "This item can no longer be returned" and no return is created
      - action: List the customer's returns
        expected: The list is unchanged; there is no return for the jacket
      - action: Start a return for the sealed sale T-shirt
        data: days since delivery = 2, sale item
        expected: The return is refused with "Sale items can't be returned" and no return is created
      - action: List the customer's returns
        expected: The list is still unchanged
    tags: [returns]
    automation: candidate
    tms_id: null

  - id: RET-12-TC-04
    title: The 30-day window counts from the delivery date, not the order date
    objective: Orders placed long before delivery still get the full window, and it still ends on day 30.
    type: functional
    behavior: mixed
    layer: unit
    priority: high
    technique: boundary-value-analysis
    covers: [AC-4]
    preconditions:
      - Two orders with an opened non-sale jacket (€80.00), placed and delivered on the dates below
    steps:
      - action: Start a return for the order placed 35 days ago and delivered exactly 30 days ago
        data: days since order = 35, days since delivery = 30
        expected: The return summary offers "Full refund €80.00" (the order date is ignored)
      - action: Start a return for the order placed 32 days ago and delivered exactly 31 days ago
        data: days since order = 32, days since delivery = 31
        expected: The return is refused with "This item can no longer be returned"
    test_data:
      timezone: Europe/Kyiv
    assumptions:
      - Days are counted in the shop's time zone, Europe/Kyiv; the ticket names none (open question 1)
    tags: [returns, boundary]
    automation: candidate
    tms_id: null
```

</details>


---

<sub>58s</sub>

### `view`

**view the file at C:\\Users\\you\\copilot\_demo\\.github\\instructions\\test-cases.instructions.md.**

`C:\Users\you\copilot_demo\.github\instructions\test-cases.instructions.md`

<details>
<summary>37 lines</summary>

```
---
name: Test case files
description: Format and conventions for test-design/<KEY>/test-cases.yaml
applyTo: "test-design/**/test-cases.yaml"
---

# Writing `test-design/<KEY>/test-cases.yaml`

This file says how the cases are written down. What goes into them (how many, which values, what an expected result may say) is in `.github/skills/cover-story/references/test-design.md`.

## The file

- The contract is `schemas/test-cases.schema.json`. Start the file with `# yaml-language-server: $schema=../../schemas/test-cases.schema.json` so editors validate it while typing.
- After every change run `npm run validate -- <file>`. A hook also validates the file after each edit and reports errors back to you.
- Top-level fields, in this order: `ticket`, `title`, `status` (`draft`), `suite` (target suite path in the TMS, e.g. `Checkout/Discount codes`), `designed_by`, `reviewed_by` (`null`), `ticket_updated` (the ticket's `updated` timestamp), `techniques`, `acceptance_criteria`, `cases`.
- `acceptance_criteria`: `AC-1`… in the ticket's order. Criteria agreed in comments get `source: "comment by <author>, <date>"`.

## Status and approval

- Change the cases only while `status` is `draft`. To change a `reviewed` or `published` file, set `status: draft` first and say so: the approval covered the old content and ends with the change.
- **Never write `status: reviewed`, `status: published`, `reviewed_by` or `approval` yourself.** The approval is a stamp over the file's content that only a person's `npm run design:approve` writes; the validator rejects a reviewed file without a matching one. `npm run design:publish` writes `tms_id` of new cases, `tms_updated_at` and `status: published`.

## A case

- `id`: `<KEY>-TC-01`, `-02`, … with this file's ticket, also for a case that updates an older ticket's TMS case. Ids are stable: never renumber, new cases go at the end.
- `title`: the rule the case proves (no "Verify …"), 120 characters at most.
- `objective`: one line on what the case proves. It is the *Intent* column of the review table.
- `type`, `behavior`, `layer`, `priority`, `technique`: values from the schema. `behavior` is `positive` (only valid values), `negative` (only invalid values) or `mixed`. `technique` is the main one behind the case's steps.
- `covers`: every AC the case checks.
- `preconditions`: what a tester prepares outside the product (an account, back-office configuration, seeded data).
- `steps`: each an `action`, optional `data` (the value this step tests), and an observable `expected` result with exact UI texts in quotes and amounts with currency (€36.00). A step that needs a fresh state says so in its `action` ("On a new cart with no code applied, …").
- `test_data`: values shared by all steps.
- `assumptions`: only when an expected result rests on something the ticket doesn't give; one short line each, with the open question's number: `- Shipping is a flat €4.99 (open question 2)`. Publishing writes these lines into the TMS case.
- `tags`: lowercase-kebab-case. Tag the 1–3 cases that best prove the feature works with `smoke`.
- `automation`: `candidate`, unless the check needs human judgement (visual, exploratory): `not-suitable`.
- Order the cases by AC, and the steps inside a case valid values first.

## Existing TMS cases: `action`

Only when the analysis found existing cases (its section *Existing coverage*, decided as in `.github/skills/cover-story/references/existing-coverage.md`):

- `new` (the default, can be left out): a case to create. `tms_id: null`; publishing sets it.
- `update`: the complete new version of an existing case. `tms_id` names it (`SHOPQA-14`), `reason` says what this ticket changes. Keep every step that still holds, word for word when nothing about it changes.
- `retire`: an existing case whose behaviour this ticket removes completely. Only `id`, `action`, `title` (as in the TMS), `tms_id`, `tms_updated_at` and `reason`.
- `keep`: an existing case whose steps already check one of this ticket's criteria as the ticket words it. Only `id`, `action`, `title`, `tms_id` and `covers`.
- For `update` and `retire`, set `tms_updated_at` to the `updated_at` the TMS returned for that case when you read it. Publishing compares the two and stops if a tester changed the case in the meantime.

## What the validator warns about

Each warning says what to fix: more cases than acceptance criteria, a case with too few or too many steps, a title that starts with "Verify", an assumption in the analysis that no case names, and more. Fix it, or tell the user why it stays.
```

</details>


---

<sub>1m 47s</sub>

### `view`

**view the file at C:\\Users\\you\\copilot\_demo\\schemas\\test-cases.schema.json.**

`C:\Users\you\copilot_demo\schemas\test-cases.schema.json`

<details>
<summary>210 lines</summary>

```
{
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "$id": "https://example.invalid/copilot-qa-demo/test-cases.schema.json",
  "title": "Test cases designed for one Jira ticket",
  "description": "File format for test-design/<TICKET>/test-cases.yaml. Written with Copilot, approved by a person, published to the test management system.",
  "type": "object",
  "additionalProperties": false,
  "required": ["ticket", "title", "status", "suite", "acceptance_criteria", "cases"],
  "properties": {
    "ticket": {
      "description": "Jira issue key the cases were designed from.",
      "type": "string",
      "pattern": "^[A-Z][A-Z0-9]+-[0-9]+$"
    },
    "title": {
      "description": "Ticket summary.",
      "type": "string",
      "minLength": 3
    },
    "status": {
      "description": "draft = being written; reviewed = approved by a person with `npm run design:approve` (required before publishing); published = in the TMS. Only draft is ever typed by hand.",
      "enum": ["draft", "reviewed", "published"]
    },
    "suite": {
      "description": "Target suite path in the TMS, segments separated by '/', e.g. 'Checkout/Discount codes'.",
      "type": "string",
      "pattern": "^[^/]+(/[^/]+)*$"
    },
    "designed_by": {
      "description": "Who or what designed the cases, e.g. 'GitHub Copilot (GPT-5.1)' or a person's name.",
      "type": "string"
    },
    "reviewed_by": {
      "description": "Name of the person who approved the cases. Written by `npm run design:approve`.",
      "type": ["string", "null"]
    },
    "approval": {
      "description": "The approval stamp: when the file was approved, and a hash of the content that was approved. Written by `npm run design:approve`, never by hand. A reviewed or published file whose content doesn't match the hash is not valid.",
      "type": ["object", "null"],
      "additionalProperties": false,
      "required": ["at", "hash"],
      "properties": {
        "at": { "type": "string", "format": "date-time" },
        "hash": { "type": "string", "pattern": "^sha256:[0-9a-f]{64}$" }
      }
    },
    "ticket_updated": {
      "description": "The ticket's 'updated' timestamp the design is based on, to detect later requirement changes.",
      "type": "string",
      "format": "date-time"
    },
    "techniques": {
      "description": "Test design techniques applied in this file.",
      "type": "array",
      "uniqueItems": true,
      "items": { "$ref": "#/$defs/technique" }
    },
    "acceptance_criteria": {
      "description": "The criteria the cases trace to: numbered from the ticket, plus criteria agreed in comments.",
      "type": "array",
      "minItems": 1,
      "items": { "$ref": "#/$defs/criterion" }
    },
    "cases": {
      "type": "array",
      "minItems": 1,
      "items": { "$ref": "#/$defs/case" }
    }
  },
  "$defs": {
    "technique": {
      "enum": [
        "equivalence-partitioning",
        "boundary-value-analysis",
        "decision-table",
        "state-transition",
        "pairwise",
        "use-case",
        "error-guessing",
        "checklist",
        "exploratory"
      ]
    },
    "criterion": {
      "type": "object",
      "additionalProperties": false,
      "required": ["id", "text"],
      "properties": {
        "id": { "type": "string", "pattern": "^AC-[0-9]+$" },
        "text": { "type": "string", "minLength": 3 },
        "source": {
          "description": "Where the criterion comes from when it is not in the description, e.g. 'comment by Olena Kravets, 2026-11-20'.",
          "type": "string"
        },
        "not_covered_reason": {
          "description": "Set only when no case covers this criterion on purpose (e.g. needs a test environment that does not exist).",
          "type": "string",
          "minLength": 10
        }
      }
    },
    "case": {
      "type": "object",
      "additionalProperties": false,
      "required": ["id", "title"],
      "allOf": [
        {
          "description": "Retired and kept cases point at an existing TMS case and need no steps; every other case is complete.",
          "if": { "required": ["action"], "properties": { "action": { "enum": ["retire", "keep"] } } },
          "then": { "required": ["tms_id"], "properties": { "tms_id": { "type": ["string", "integer"] } } },
          "else": { "required": ["type", "behavior", "priority", "technique", "covers", "steps"] }
        },
        {
          "description": "Updating or retiring an existing TMS case needs its id and a reason.",
          "if": { "required": ["action"], "properties": { "action": { "enum": ["update", "retire"] } } },
          "then": { "required": ["tms_id", "reason"], "properties": { "tms_id": { "type": ["string", "integer"] } } }
        },
        {
          "description": "A kept case says which criteria it still covers.",
          "if": { "required": ["action"], "properties": { "action": { "const": "keep" } } },
          "then": { "required": ["covers"] }
        }
      ],
      "properties": {
        "id": {
          "description": "<TICKET>-TC-<nn> of this file's ticket, stable across edits — also for cases that update an older ticket's TMS case.",
          "type": "string",
          "pattern": "^[A-Z][A-Z0-9]+-[0-9]+-TC-[0-9]{2,3}$"
        },
        "action": {
          "description": "What publishing does with the case. new (default) = create it; update = change the existing TMS case tms_id to this version; retire = mark tms_id deprecated; keep = tms_id still covers the criteria as it is, nothing is written.",
          "enum": ["new", "update", "retire", "keep"]
        },
        "reason": {
          "description": "Why an existing case is updated or retired, in terms of this ticket. Becomes the change line in the TMS case's description.",
          "type": "string",
          "minLength": 10
        },
        "title": { "type": "string", "minLength": 10, "maxLength": 120 },
        "objective": { "type": "string" },
        "type": {
          "enum": ["functional", "security", "accessibility", "usability", "performance", "compatibility", "regression"]
        },
        "behavior": {
          "description": "positive = only valid values; negative = only invalid values; mixed = both, as separate steps.",
          "enum": ["positive", "negative", "mixed"]
        },
        "layer": {
          "description": "Lowest level where the check can be automated (test pyramid).",
          "enum": ["e2e", "api", "unit"]
        },
        "priority": { "enum": ["critical", "high", "medium", "low"] },
        "technique": { "$ref": "#/$defs/technique" },
        "covers": {
          "type": "array",
          "minItems": 1,
          "uniqueItems": true,
          "items": { "type": "string", "pattern": "^AC-[0-9]+$" }
        },
        "preconditions": {
          "type": "array",
          "items": { "type": "string", "minLength": 3 }
        },
        "steps": {
          "type": "array",
          "description": "One step per tested value (boundary, partition, decision-table column, pairwise row), each with its own expected result.",
          "minItems": 1,
          "maxItems": 15,
          "items": { "$ref": "#/$defs/step" }
        },
        "test_data": {
          "type": "object",
          "additionalProperties": { "type": ["string", "number", "boolean"] }
        },
        "tags": {
          "type": "array",
          "uniqueItems": true,
          "items": { "type": "string", "pattern": "^[a-z0-9][a-z0-9-]*$" }
        },
        "assumptions": {
          "description": "What this case's expected results take for granted that the ticket doesn't say, one line each, with the open question it waits on: 'Shipping is a flat €4.99 (open question 2)'. Publishing carries them into the TMS case, so a tester who sees a step fail knows the value was a guess. Leave it out when the case assumes nothing.",
          "type": "array",
          "minItems": 1,
          "uniqueItems": true,
          "items": { "type": "string", "minLength": 10 }
        },
        "automation": { "enum": ["candidate", "not-suitable", "automated"] },
        "tms_id": {
          "description": "ID of the case in the test management tool, e.g. SHOPQA-7. For new cases the publisher sets it; for update, retire and keep it names the existing case.",
          "type": ["string", "integer", "null"]
        },
        "tms_updated_at": {
          "description": "The `updated_at` of the TMS case as this file last saw it. For update and retire: copy it from the case when you read it. Publishing stops before it overwrites a case that changed since, and refreshes the value after it wrote.",
          "type": "string",
          "format": "date-time"
        }
      }
    },
    "step": {
      "type": "object",
      "additionalProperties": false,
      "required": ["action", "expected"],
      "properties": {
        "action": { "type": "string", "minLength": 3 },
        "expected": { "type": "string", "minLength": 3 },
        "data": { "type": "string" }
      }
    }
  }
}
```

</details>


---

<sub>2m 14s</sub>

### `jira-atlassianUserInfo` — Failed

<details>
<summary>Arguments</summary>

```json
{}
```

</details>

```
Permission denied because no interactive user response was available. Retry in an interactive session so the user can approve it, or try an alternative that does not require this permission.
```


---

<sub>3m 43s</sub>

### `powershell`

**List contents of the SCRUM-7 design folder**

<details>
<summary>Arguments</summary>

```json
{
  "command": "Get-ChildItem -Recurse test-design\\SCRUM-7 | Select-Object FullName, Length",
  "description": "List contents of the SCRUM-7 design folder"
}
```

</details>

```

<shellId: 1 completed with exit code 0>
```


---

<sub>4m 3s</sub>

### `create`

**create a new file at C:\\Users\\you\\copilot\_demo\\test-design\\SCRUM-7\\analysis.md.**

`C:\Users\you\copilot_demo\test-design\SCRUM-7\analysis.md`

```
Created file C:\Users\you\copilot_demo\test-design\SCRUM-7\analysis.md with 3545 characters
```


---

<sub>4m 4s</sub>

### `create`

**create a new file at C:\\Users\\you\\copilot\_demo\\test-design\\SCRUM-7\\test-cases.yaml.**

`C:\Users\you\copilot_demo\test-design\SCRUM-7\test-cases.yaml`

<details>
<summary>8 lines</summary>

```
Created file C:\Users\you\copilot_demo\test-design\SCRUM-7\test-cases.yaml with 4761 characters

Tool "create" succeeded. Additional guidance from postToolUse hooks:
Automatic check after your edit (same as npm run validate):
test-design/SCRUM-7/test-cases.yaml has 1 validation error(s):
- cannot parse YAML: Unexpected scalar at node end at line 21, column 27:

    title: "Name (Z - A)" sorts names in descending order ignoring case
                          ^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^

Fix the errors before you continue, and the warnings too or say in your summary why not.
```

</details>


---

<sub>4m 19s</sub>

### `edit`

**edit the file at C:\\Users\\you\\copilot\_demo\\test-design\\SCRUM-7\\test-cases.yaml.**

`C:\Users\you\copilot_demo\test-design\SCRUM-7\test-cases.yaml`

<details>
<summary>8 lines</summary>

```
File C:\Users\you\copilot_demo\test-design\SCRUM-7\test-cases.yaml updated with changes.

Tool "edit" succeeded. Additional guidance from postToolUse hooks:
Automatic check after your edit (same as npm run validate):
test-design/SCRUM-7/test-cases.yaml has 1 validation error(s):
- cannot parse YAML: Nested mappings are not allowed in compact mappings at line 22, column 16:

    objective: The reported bug is fixed: a lowercase first letter no longer st…
               ^

Fix the errors before you continue, and the warnings too or say in your summary why not.
```

</details>


---

<sub>4m 19s</sub>

### `edit`

**edit the file at C:\\Users\\you\\copilot\_demo\\test-design\\SCRUM-7\\test-cases.yaml.**

`C:\Users\you\copilot_demo\test-design\SCRUM-7\test-cases.yaml`

<details>
<summary>8 lines</summary>

```
File C:\Users\you\copilot_demo\test-design\SCRUM-7\test-cases.yaml updated with changes.

Tool "edit" succeeded. Additional guidance from postToolUse hooks:
Automatic check after your edit (same as npm run validate):
test-design/SCRUM-7/test-cases.yaml has 1 validation error(s):
- cannot parse YAML: Nested mappings are not allowed in compact mappings at line 22, column 16:

    objective: The reported bug is fixed: a lowercase first letter no longer st…
               ^

Fix the errors before you continue, and the warnings too or say in your summary why not.
```

</details>


---

<sub>4m 58s</sub>

### `create` — Failed

**create a new file at C:\\Users\\you\\copilot\_demo\\test-design\\SCRUM-7\\test-cases.yaml.**

`C:\Users\you\copilot_demo\test-design\SCRUM-7\test-cases.yaml`

```
Path already exists
```


---

<sub>5m 3s</sub>

### `view`

**view the file at C:\\Users\\you\\copilot\_demo\\test-design\\SCRUM-7\\test-cases.yaml.**

`C:\Users\you\copilot_demo\test-design\SCRUM-7\test-cases.yaml`

<details>
<summary>90 lines</summary>

```
# yaml-language-server: $schema=../../schemas/test-cases.schema.json
ticket: SCRUM-7
title: Sorting by "Name (Z - A)" puts lowercase product names at the end
status: draft
suite: Catalog
designed_by: GitHub Copilot (DeepSeek V4 Pro)
reviewed_by: null
ticket_updated: 2026-12-04T11:30:00Z
techniques: [equivalence-partitioning, checklist]

acceptance_criteria:
  - id: AC-1
    text: Choosing "Name (Z - A)" sorts products by name in descending order, ignoring case.
  - id: AC-2
    text: Choosing "Name (A - Z)" sorts products by name in ascending order, ignoring case.
  - id: AC-3
    text: Price sorting is not affected.

cases:
  - id: SCRUM-7-TC-01
    title: '"Name (Z - A)" sorts names in descending order ignoring case'
    objective: The reported bug is fixed: a lowercase first letter no longer strands a name at the end of the list.
    type: functional
    behavior: positive
    layer: e2e
    priority: low
    technique: equivalence-partitioning
    covers: [AC-1]
    preconditions:
      - A product list containing "Wrench" (€12.00), "Drill" (€39.00), "mini drill bits set" (€5.00) and "apple peeler" (€20.00)
    steps:
      - action: Open the product list
        expected: The list shows "Wrench", "Drill", "mini drill bits set" and "apple peeler"
      - action: Choose "Name (Z - A)" in the sort drop-down
        expected: Products are ordered by name descending, ignoring case: "Wrench", "mini drill bits set", "Drill", "apple peeler"
      - action: Check where the lowercase name sits
        data: name starts with a lowercase letter = "mini drill bits set"
        expected: "mini drill bits set" appears between "Wrench" and "Drill" (M between W and D), not after the capitalized names
      - action: Check the last product in the list
        data: name starts with a lowercase letter = "apple peeler"
        expected: "apple peeler" is last (A is the lowest letter); no lowercase name is stranded below the capitalized ones
    tags: [catalog, smoke]
    automation: candidate
    tms_id: null

  - id: SCRUM-7-TC-02
    title: '"Name (A - Z)" sorts names in ascending order ignoring case'
    objective: The mirror defect is fixed: lowercase names no longer jump to the front of an ascending sort.
    type: functional
    behavior: positive
    layer: e2e
    priority: low
    technique: equivalence-partitioning
    covers: [AC-2]
    preconditions:
      - A product list containing "Wrench" (€12.00), "Drill" (€39.00), "mini drill bits set" (€5.00) and "apple peeler" (€20.00)
    steps:
      - action: Open the product list
        expected: The list shows "Wrench", "Drill", "mini drill bits set" and "apple peeler"
      - action: Choose "Name (A - Z)" in the sort drop-down
        expected: Products are ordered by name ascending, ignoring case: "apple peeler", "Drill", "mini drill bits set", "Wrench"
      - action: Check where the lowercase name sits
        data: name starts with a lowercase letter = "mini drill bits set"
        expected: "mini drill bits set" appears between "Drill" and "Wrench" (M between D and W), interleaved with the capitalized names
      - action: Check the first product in the list
        data: name starts with a lowercase letter = "apple peeler"
        expected: "apple peeler" is first (A is the lowest letter), before "Drill"; lowercase names no longer come before all capitalized ones
    tags: [catalog]
    automation: candidate
    tms_id: null

  - id: SCRUM-7-TC-03
    title: Price sorting still orders by price after the name-sort fix
    objective: The name-sort fix leaves price ordering untouched.
    type: regression
    behavior: positive
    layer: e2e
    priority: low
    technique: checklist
    covers: [AC-3]
    preconditions:
      - A product list containing "Wrench" (€12.00), "Drill" (€39.00), "mini drill bits set" (€5.00) and "apple peeler" (€20.00)
    steps:
      - action: Open the product list
        expected: The list shows "Wrench" (€12.00), "Drill" (€39.00), "mini drill bits set" (€5.00) and "apple peeler" (€20.00)
      - action: Choose "Price (low to high)" in the sort drop-down
        expected: Products are ordered by price ascending: "mini drill bits set" (€5.00), "Wrench" (€12.00), "apple peeler" (€20.00), "Drill" (€39.00) — by price, not by name
      - action: Choose "Price (high to low)" in the sort drop-down
        expected: Products are ordered by price descending: "Drill" (€39.00), "apple peeler" (€20.00), "Wrench" (€12.00), "mini drill bits set" (€5.00)
    assumptions:
      - The price sort options are labelled "Price (low to high)" and "Price (high to low)", and "not affected" means products stay ordered by price (open question 2)
    tags: [catalog, regression]
    automation: candidate
    tms_id: null
```

</details>


---

<sub>5m 3s</sub>

### Notification

Discovered test-cases.instructions.md from .github\instructions/

---

<sub>5m 42s</sub>

### `edit`

**edit the file at C:\\Users\\you\\copilot\_demo\\test-design\\SCRUM-7\\test-cases.yaml.**

`C:\Users\you\copilot_demo\test-design\SCRUM-7\test-cases.yaml`

<details>
<summary>6 lines</summary>

```
File C:\Users\you\copilot_demo\test-design\SCRUM-7\test-cases.yaml updated with changes.

Tool "edit" succeeded. Additional guidance from postToolUse hooks:
Automatic check after your edit (same as npm run validate):
test-design/SCRUM-7/test-cases.yaml has 1 warning(s):
- no invalid-value steps — check invalid inputs, error handling and abuse paths
Fix the warnings, or say in your summary why not.
```

</details>


---

<sub>5m 43s</sub>

### `edit`

**edit the file at C:\\Users\\you\\copilot\_demo\\test-design\\SCRUM-7\\test-cases.yaml.**

`C:\Users\you\copilot_demo\test-design\SCRUM-7\test-cases.yaml`

<details>
<summary>6 lines</summary>

```
File C:\Users\you\copilot_demo\test-design\SCRUM-7\test-cases.yaml updated with changes.

Tool "edit" succeeded. Additional guidance from postToolUse hooks:
Automatic check after your edit (same as npm run validate):
test-design/SCRUM-7/test-cases.yaml has 1 warning(s):
- no invalid-value steps — check invalid inputs, error handling and abuse paths
Fix the warnings, or say in your summary why not.
```

</details>


---

<sub>5m 44s</sub>

### `edit`

**edit the file at C:\\Users\\you\\copilot\_demo\\test-design\\SCRUM-7\\test-cases.yaml.**

`C:\Users\you\copilot_demo\test-design\SCRUM-7\test-cases.yaml`

<details>
<summary>6 lines</summary>

```
File C:\Users\you\copilot_demo\test-design\SCRUM-7\test-cases.yaml updated with changes.

Tool "edit" succeeded. Additional guidance from postToolUse hooks:
Automatic check after your edit (same as npm run validate):
test-design/SCRUM-7/test-cases.yaml has 1 warning(s):
- no invalid-value steps — check invalid inputs, error handling and abuse paths
Fix the warnings, or say in your summary why not.
```

</details>


---

<sub>5m 44s</sub>

### `edit`

**edit the file at C:\\Users\\you\\copilot\_demo\\test-design\\SCRUM-7\\test-cases.yaml.**

`C:\Users\you\copilot_demo\test-design\SCRUM-7\test-cases.yaml`

<details>
<summary>6 lines</summary>

```
File C:\Users\you\copilot_demo\test-design\SCRUM-7\test-cases.yaml updated with changes.

Tool "edit" succeeded. Additional guidance from postToolUse hooks:
Automatic check after your edit (same as npm run validate):
test-design/SCRUM-7/test-cases.yaml has 1 warning(s):
- no invalid-value steps — check invalid inputs, error handling and abuse paths
Fix the warnings, or say in your summary why not.
```

</details>


---

<sub>5m 45s</sub>

### `edit`

**edit the file at C:\\Users\\you\\copilot\_demo\\test-design\\SCRUM-7\\test-cases.yaml.**

`C:\Users\you\copilot_demo\test-design\SCRUM-7\test-cases.yaml`

<details>
<summary>6 lines</summary>

```
File C:\Users\you\copilot_demo\test-design\SCRUM-7\test-cases.yaml updated with changes.

Tool "edit" succeeded. Additional guidance from postToolUse hooks:
Automatic check after your edit (same as npm run validate):
test-design/SCRUM-7/test-cases.yaml has 1 warning(s):
- no invalid-value steps — check invalid inputs, error handling and abuse paths
Fix the warnings, or say in your summary why not.
```

</details>


---

<sub>5m 45s</sub>

### `edit`

**edit the file at C:\\Users\\you\\copilot\_demo\\test-design\\SCRUM-7\\test-cases.yaml.**

`C:\Users\you\copilot_demo\test-design\SCRUM-7\test-cases.yaml`

<details>
<summary>6 lines</summary>

```
File C:\Users\you\copilot_demo\test-design\SCRUM-7\test-cases.yaml updated with changes.

Tool "edit" succeeded. Additional guidance from postToolUse hooks:
Automatic check after your edit (same as npm run validate):
test-design/SCRUM-7/test-cases.yaml has 1 warning(s):
- no invalid-value steps — check invalid inputs, error handling and abuse paths
Fix the warnings, or say in your summary why not.
```

</details>


---

<sub>5m 46s</sub>

### `edit`

**edit the file at C:\\Users\\you\\copilot\_demo\\test-design\\SCRUM-7\\test-cases.yaml.**

`C:\Users\you\copilot_demo\test-design\SCRUM-7\test-cases.yaml`

<details>
<summary>6 lines</summary>

```
File C:\Users\you\copilot_demo\test-design\SCRUM-7\test-cases.yaml updated with changes.

Tool "edit" succeeded. Additional guidance from postToolUse hooks:
Automatic check after your edit (same as npm run validate):
test-design/SCRUM-7/test-cases.yaml has 1 warning(s):
- no invalid-value steps — check invalid inputs, error handling and abuse paths
Fix the warnings, or say in your summary why not.
```

</details>


---

<sub>5m 47s</sub>

### `edit`

**edit the file at C:\\Users\\you\\copilot\_demo\\test-design\\SCRUM-7\\test-cases.yaml.**

`C:\Users\you\copilot_demo\test-design\SCRUM-7\test-cases.yaml`

<details>
<summary>6 lines</summary>

```
File C:\Users\you\copilot_demo\test-design\SCRUM-7\test-cases.yaml updated with changes.

Tool "edit" succeeded. Additional guidance from postToolUse hooks:
Automatic check after your edit (same as npm run validate):
test-design/SCRUM-7/test-cases.yaml has 1 warning(s):
- no invalid-value steps — check invalid inputs, error handling and abuse paths
Fix the warnings, or say in your summary why not.
```

</details>


---

<sub>5m 47s</sub>

### `edit`

**edit the file at C:\\Users\\you\\copilot\_demo\\test-design\\SCRUM-7\\test-cases.yaml.**

`C:\Users\you\copilot_demo\test-design\SCRUM-7\test-cases.yaml`

<details>
<summary>6 lines</summary>

```
File C:\Users\you\copilot_demo\test-design\SCRUM-7\test-cases.yaml updated with changes.

Tool "edit" succeeded. Additional guidance from postToolUse hooks:
Automatic check after your edit (same as npm run validate):
test-design/SCRUM-7/test-cases.yaml has 1 warning(s):
- no invalid-value steps — check invalid inputs, error handling and abuse paths
Fix the warnings, or say in your summary why not.
```

</details>


---

<sub>5m 48s</sub>

### `edit`

**edit the file at C:\\Users\\you\\copilot\_demo\\test-design\\SCRUM-7\\test-cases.yaml.**

`C:\Users\you\copilot_demo\test-design\SCRUM-7\test-cases.yaml`

<details>
<summary>6 lines</summary>

```
File C:\Users\you\copilot_demo\test-design\SCRUM-7\test-cases.yaml updated with changes.

Tool "edit" succeeded. Additional guidance from postToolUse hooks:
Automatic check after your edit (same as npm run validate):
test-design/SCRUM-7/test-cases.yaml has 1 warning(s):
- no invalid-value steps — check invalid inputs, error handling and abuse paths
Fix the warnings, or say in your summary why not.
```

</details>


---

<sub>5m 58s</sub>

### `powershell`

**Validate the YAML and print the review table**

<details>
<summary>Arguments</summary>

```json
{
  "command": "npm run validate -- test-design/SCRUM-7/test-cases.yaml; npm run design:review -- SCRUM-7",
  "description": "Validate the YAML and print the review table"
}
```

</details>

<details>
<summary>16 lines</summary>

```
> copilot-qa-demo@0.1.0 validate
> node scripts/validate-test-cases.ts test-design/SCRUM-7/test-cases.yaml

ok   test-design/SCRUM-7/test-cases.yaml
     warning: no invalid-value steps — check invalid inputs, error handling and abuse paths

1 file(s), 0 error(s).

> copilot-qa-demo@0.1.0 design:review
> node scripts/design-review.ts SCRUM-7

**SCRUM-7: 3 cases for 3 acceptance criteria** (3 low), status `draft`

| Case | Title | Priority | Covers | Steps | Intent |
|---|---|---|---|---|---|
| SCRUM-7-TC-01 | "Name (Z - A)" sorts names in descending order ignoring case | low | AC-1 | 4 | The reported bug is fixed: a lowercase first letter no longer strands a name at the end of the list. |
| SCRUM-7-TC-02 | "Name (A - Z)" sorts names in ascending order ignoring case | low | AC-2 | 4 | The mirror defect is fixed: lowercase names no longer jump to the front of an ascending sort. |
| SCRUM-7-TC-03 | Price sorting still orders by price after the name-sort fix | low | AC-3 | 3 | The name-sort fix leaves price ordering untouched. |

**Assumptions**, not in the ticket. Each goes into the TMS with its case, marked as an assumption:
- SCRUM-7-TC-03: The price sort options are labelled "Price (low to high)" and "Price (high to low)", and "not affected" means products stay ordered by price (open question 2)
<shellId: 2 completed with exit code 0>
```

</details>


---

<sub>6m 7s</sub>

### Copilot

Done. Here's the coverage for SCRUM-7 (a bug: the product list sorts names case-sensitively).

**SCRUM-7: 3 cases for 3 acceptance criteria** (3 low), status `draft`

| Case | Title | Priority | Covers | Steps | Intent |
|---|---|---|---|---|---|
| SCRUM-7-TC-01 | "Name (Z - A)" sorts names in descending order ignoring case | low | AC-1 | 4 | The reported bug is fixed: a lowercase first letter no longer strands a name at the end of the list. |
| SCRUM-7-TC-02 | "Name (A - Z)" sorts names in ascending order ignoring case | low | AC-2 | 4 | The mirror defect is fixed: lowercase names no longer jump to the front of an ascending sort. |
| SCRUM-7-TC-03 | Price sorting still orders by price after the name-sort fix | low | AC-3 | 3 | The name-sort fix leaves price ordering untouched. |

**Assumptions**, not in the ticket. Each goes into the TMS with its case, marked as an assumption:
- SCRUM-7-TC-03: The price sort options are labelled "Price (low to high)" and "Price (high to low)", and "not affected" means products stay ordered by price (open question 2)

**Verdict**: Ready with questions. Techniques: equivalence-partitioning (both name directions), checklist for the price regression. Sources I couldn't read: none — ticket + 0 comments, no subtasks/links, no tool shows PRs.

**Open questions**
1. When two names differ only in case ("Apple" vs "apple"), which comes first? The ticket only says "ignoring case" (no case affected — my test data avoids ties).
2. The price-sort options aren't named in the ticket; the regression case assumes their labels and direction.

The one validator warning is intentional: a sort dropdown takes no invalid input, so there's no error/abuse path to test — the only failure is wrong ordering, checked by TC-01/TC-02.

Files: `test-design/SCRUM-7/analysis.md`, `test-design/SCRUM-7/test-cases.yaml`.

Read the cases and tell me what to change — change/add/drop a case, answer an open question, or get an independent review in a new chat ("Review test-design/SCRUM-7/test-cases.yaml against SCRUM-7."). When you're happy, approve it yourself with `npm run design:approve -- SCRUM-7` in your terminal.

---

<sub>Generated by [GitHub Copilot CLI](https://github.com/features/copilot/cli)</sub>
