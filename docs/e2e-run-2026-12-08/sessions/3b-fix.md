# Copilot CLI Session

> [!NOTE]
> - **Session ID:** `4b8400f8-b35c-4a95-8982-69b461a0396a`  
> - **Started:** 12/8/2026, 8:13:36 AM  
> - **Duration:** 2m 0s  
> - **Exported:** 12/8/2026, 8:15:36 AM  

---

<sub>2s</sub>

### Warning

MCP servers: 3 still pending (playwright, playwright-auth, tms). Open /mcp for details.

---

<sub>2s</sub>

### User

Fix these review findings in the SCRUM-7 design: (1) should fix: SCRUM-7-TC-01 and SCRUM-7-TC-02, steps 3-4 re-assert positions that step 2's exact ordering already proves; fold them into step 2 or keep one focused check. (2) nit: tag SCRUM-7-TC-02 smoke too, like TC-01.

---

<sub>12s</sub>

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
    objective: 'The reported bug is fixed: a lowercase first letter no longer strands a name at the end of the list.'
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
        expected: 'Products are ordered by name descending, ignoring case: "Wrench", "mini drill bits set", "Drill", "apple peeler"'
      - action: Check where the lowercase name sits
        data: name starts with a lowercase letter = "mini drill bits set"
        expected: '"mini drill bits set" appears between "Wrench" and "Drill" (M between W and D), not after the capitalized names'
      - action: Check the last product in the list
        data: name starts with a lowercase letter = "apple peeler"
        expected: '"apple peeler" is last (A is the lowest letter); no lowercase name is stranded below the capitalized ones'
    tags: [catalog, smoke]
    automation: candidate
    tms_id: null

  - id: SCRUM-7-TC-02
    title: '"Name (A - Z)" sorts names in ascending order ignoring case'
    objective: 'The mirror defect is fixed: lowercase names no longer jump to the front of an ascending sort.'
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
        expected: 'Products are ordered by name ascending, ignoring case: "apple peeler", "Drill", "mini drill bits set", "Wrench"'
      - action: Check where the lowercase name sits
        data: name starts with a lowercase letter = "mini drill bits set"
        expected: '"mini drill bits set" appears between "Drill" and "Wrench" (M between D and W), interleaved with the capitalized names'
      - action: Check the first product in the list
        data: name starts with a lowercase letter = "apple peeler"
        expected: '"apple peeler" is first (A is the lowest letter), before "Drill"; lowercase names no longer come before all capitalized ones'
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
        expected: 'Products are ordered by price ascending: "mini drill bits set" (€5.00), "Wrench" (€12.00), "apple peeler" (€20.00), "Drill" (€39.00) — by price, not by name'
      - action: Choose "Price (high to low)" in the sort drop-down
        expected: 'Products are ordered by price descending: "Drill" (€39.00), "apple peeler" (€20.00), "Wrench" (€12.00), "mini drill bits set" (€5.00)'
    assumptions:
      - The price sort options are labelled "Price (low to high)" and "Price (high to low)", and "not affected" means products stay ordered by price (open question 2)
    tags: [catalog, regression]
    automation: candidate
    tms_id: null
```

</details>


---

<sub>12s</sub>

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

<sub>12s</sub>

### Notification

Discovered test-cases.instructions.md from .github\instructions/

---

<sub>42s</sub>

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

<sub>42s</sub>

### `view`

**view the file at C:\\Users\\you\\copilot\_demo\\test-design\\SCRUM-7\\analysis.md.**

`C:\Users\you\copilot_demo\test-design\SCRUM-7\analysis.md`

<details>
<summary>48 lines</summary>

```
# SCRUM-7 — Sorting by "Name (Z - A)" puts lowercase product names at the end: test analysis

| | |
|---|---|
| Ticket | SCRUM-7 (Bug, To Do, priority Low) |
| Ticket last updated | 2026-12-04T11:30:00Z |
| Analysed by | GitHub Copilot (DeepSeek V4 Pro) for [user name] |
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
```

</details>


---

<sub>42s</sub>

### Notification

Discovered test-analysis.instructions.md from .github\instructions/

---

<sub>57s</sub>

### Copilot

Both findings are clear. I'll fold steps 3–4 into step 2 (which already asserts the exact ordering) for TC-01 and TC-02, and add the `smoke` tag to TC-02.

---

<sub>59s</sub>

### `edit`

**edit the file at C:\\Users\\you\\copilot\_demo\\test-design\\SCRUM-7\\test-cases.yaml.**

`C:\Users\you\copilot_demo\test-design\SCRUM-7\test-cases.yaml`

<details>
<summary>8 lines</summary>

```
File C:\Users\you\copilot_demo\test-design\SCRUM-7\test-cases.yaml updated with changes.

Tool "edit" succeeded. Additional guidance from postToolUse hooks:
Automatic check after your edit (same as npm run validate):
test-design/SCRUM-7/test-cases.yaml has 3 warning(s):
- SCRUM-7-TC-01: 2 step(s) — an e2e case is a journey: start with the steps that get there the way a user does and check everything that changes, or make this check a step of another case that passes the same spot
- SCRUM-7-TC-02: 2 step(s) — an e2e case is a journey: start with the steps that get there the way a user does and check everything that changes, or make this check a step of another case that passes the same spot
- no invalid-value steps — check invalid inputs, error handling and abuse paths
Fix the warnings, or say in your summary why not.
```

</details>


---

<sub>59s</sub>

### `edit`

**edit the file at C:\\Users\\you\\copilot\_demo\\test-design\\SCRUM-7\\test-cases.yaml.**

`C:\Users\you\copilot_demo\test-design\SCRUM-7\test-cases.yaml`

<details>
<summary>8 lines</summary>

```
File C:\Users\you\copilot_demo\test-design\SCRUM-7\test-cases.yaml updated with changes.

Tool "edit" succeeded. Additional guidance from postToolUse hooks:
Automatic check after your edit (same as npm run validate):
test-design/SCRUM-7/test-cases.yaml has 3 warning(s):
- SCRUM-7-TC-01: 2 step(s) — an e2e case is a journey: start with the steps that get there the way a user does and check everything that changes, or make this check a step of another case that passes the same spot
- SCRUM-7-TC-02: 2 step(s) — an e2e case is a journey: start with the steps that get there the way a user does and check everything that changes, or make this check a step of another case that passes the same spot
- no invalid-value steps — check invalid inputs, error handling and abuse paths
Fix the warnings, or say in your summary why not.
```

</details>


---

<sub>1m 42s</sub>

### Copilot

The validator wants 3+ steps for e2e (a journey). I'll keep one focused check (the lowercase-name position) as step 3 and drop the other redundant re-assertion — this matches the reviewer's "keep one focused check" option and avoids the too-few-steps warning.

---

<sub>1m 49s</sub>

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

<sub>1m 49s</sub>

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

<sub>1m 56s</sub>

### `view`

**view the file at C:\\Users\\you\\copilot\_demo\\test-design\\SCRUM-7\\test-cases.yaml.**

`C:\Users\you\copilot_demo\test-design\SCRUM-7\test-cases.yaml`

<details>
<summary>84 lines</summary>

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
    objective: 'The reported bug is fixed: a lowercase first letter no longer strands a name at the end of the list.'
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
        expected: 'Products are ordered by name descending, ignoring case: "Wrench", "mini drill bits set", "Drill", "apple peeler"'
      - action: Check where the lowercase name sits
        data: name starts with a lowercase letter = "mini drill bits set"
        expected: '"mini drill bits set" appears between "Wrench" and "Drill" (M between W and D), not stranded below the capitalized names'
    tags: [catalog, smoke]
    automation: candidate
    tms_id: null

  - id: SCRUM-7-TC-02
    title: '"Name (A - Z)" sorts names in ascending order ignoring case'
    objective: 'The mirror defect is fixed: lowercase names no longer jump to the front of an ascending sort.'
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
        expected: 'Products are ordered by name ascending, ignoring case: "apple peeler", "Drill", "mini drill bits set", "Wrench"'
      - action: Check where the lowercase name sits
        data: name starts with a lowercase letter = "mini drill bits set"
        expected: '"mini drill bits set" appears between "Drill" and "Wrench" (M between D and W), interleaved with the capitalized names'
    tags: [catalog, smoke]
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
        expected: 'Products are ordered by price ascending: "mini drill bits set" (€5.00), "Wrench" (€12.00), "apple peeler" (€20.00), "Drill" (€39.00) — by price, not by name'
      - action: Choose "Price (high to low)" in the sort drop-down
        expected: 'Products are ordered by price descending: "Drill" (€39.00), "apple peeler" (€20.00), "Wrench" (€12.00), "mini drill bits set" (€5.00)'
    assumptions:
      - The price sort options are labelled "Price (low to high)" and "Price (high to low)", and "not affected" means products stay ordered by price (open question 2)
    tags: [catalog, regression]
    automation: candidate
    tms_id: null
```

</details>


---

<sub>2m 0s</sub>

### Copilot

Both findings are fixed in `test-design/SCRUM-7/test-cases.yaml`:

1. **Steps 3–4 folded down to one focused check** in TC-01 and TC-02. The redundant "last product" / "first product" re-assertions are removed; step 2 keeps the exact full ordering, and step 3 keeps the one check that isolates the bug — where the lowercase name sits (between capitalized names, not stranded).
2. **`smoke` added to TC-02** — now `[catalog, smoke]`, matching TC-01.

Validation now passes with one remaining warning: *"no invalid-value steps"*. I left that as is — the sort drop-down is a fixed set of options with no free-form input, error-handling or abuse path, so there's nothing meaningful to test negatively for this bug fix.

---

<sub>Generated by [GitHub Copilot CLI](https://github.com/features/copilot/cli)</sub>
