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
