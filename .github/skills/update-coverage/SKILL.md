---
name: update-coverage
description: Brings existing test cases in the test management system up to date after requirements change. Follows the links between Jira and the TMS (each published case names its source ticket and carries its key as a tag; tickets link to each other and list their cases in a comment) to find the cases a follow-up story, a bug fix or an edited ticket affects, decides which to update, retire, keep or add, and goes through the change with the user in the chat until it is ready for a person to approve. Use when the user asks to update, refresh or maintain the test coverage or the existing test cases for a Jira key, when a story changes behaviour that older tickets already test, when a ticket changed after its cases were published, or when asked which cases are out of date or what a change breaks.
---

# Update test coverage after a change

The user gives you the Jira key of a change: a follow-up story, a bug fix, or a ticket that was edited after its cases were published. They get `test-design/<KEY>/analysis.md` with a traceability table, and `test-design/<KEY>/test-cases.yaml` with what to update, retire, keep and add, gone through with them in this chat.

The danger in this work is losing a check that still holds. Every step of an existing case either stays, or the ticket says why it goes. And a behaviour that already has a case gets that case updated, not a second case beside it.

Read each file below when its step comes, not from memory.

## 1. Trace what the change touches

1. **Read the change** as in section 1 of [../cover-story/references/analysis.md](../cover-story/references/analysis.md): the ticket, its comments, subtasks, linked tickets and parent epic.
2. **From Jira to the TMS:** for the ticket, each linked ticket, each subtask and the parent, find the published cases as in [../cover-story/references/existing-coverage.md](../cover-story/references/existing-coverage.md), and `qase_get` every case that could be affected.
3. **From the TMS back to Jira:** every case you found names its source in its description (`Source: <KEY>-TC-nn …`). Read each source ticket you haven't read yet (one level only), so you know which criterion the case was written for.
4. **An edited ticket:** if `test-design/<KEY>/test-cases.yaml` exists and is published, compare its `ticket_updated` with the ticket's `updated`, its `acceptance_criteria` with the ticket's criteria now, and read every comment added since. What changed is the change you cover.
5. Run `npm run design:init -- <KEY>` (it creates the folder if it doesn't exist).

## 2. Decide, case by case

Write the analysis from [../cover-story/assets/analysis-template.md](../cover-story/assets/analysis-template.md). Under *Existing coverage*, put a traceability table:

| TMS case | Source ticket and criterion | What the change does to it | Decision |
|---|---|---|---|

Decide with the table in [../cover-story/references/existing-coverage.md](../cover-story/references/existing-coverage.md): `update`, `retire`, `keep`, or leave out. For each criterion of the change, in this order:

1. **An existing case checks the same control or message** (a Remove button, a notice being announced): the criterion becomes new steps of that case (`update`), also when another case's path passes the same spot.
2. **It continues the path of a case you update** (the same cart change undone, the next state of the same line): it becomes that case's next steps, not a new case that repeats the setup.
3. **Nothing existing touches it:** a `new` case. Quote the ticket for every decision. A case you aren't sure about is an open question with no entry in the file.

## 3. Write the design

- `test-cases.yaml` in the format of `.github/instructions/test-cases.instructions.md`, with `action`, `tms_id`, `tms_updated_at` and `reason` where they apply.
- An `update` is the complete new version of the case: every step that still holds, word for word when nothing about it changes, plus what the change adds.
- New steps and new cases follow [../cover-story/references/test-design.md](../cover-story/references/test-design.md): values from its table *Pick the values*, expected results that say what the ticket says.
- Run `npm run validate -- test-design/<KEY>/test-cases.yaml`, then go through *Check before you show it* at the end of `test-design.md`.

## 4. Show it

1. Run `npm run design:review -- <KEY>` and paste what it prints unchanged.
2. Below it, a short list per updated or retired case: **the steps that leave the TMS** (checks a tester would no longer run) and why the ticket allows it. If a leaving step isn't explained by the ticket, fix the design before you show it.
3. The open questions, and the sources you couldn't read.

## 5. Go through it with the user

Stay in this chat until the user is satisfied:

- **A correction:** edit the file (case ids stay as they are), validate, and show the table again.
- **An answered open question:** write the answer into the analysis with who gave it, and update the cases that rested on it.
- **"Looks good":** they approve it by running `npm run design:approve -- <KEY>` in their own terminal. Approving is theirs alone; you can't run it.
- **After the approval:** offer to publish ("Publish <KEY>."); don't start it unasked. The publishing plan lists the steps that leave the TMS once more: ask the user to read that list against yours.

## Boundaries

- Write only inside `test-design/<KEY>/`. Never change a TMS case with the `qase_*` tools: publishing does that, after the approval.
- Retired cases are deprecated, never deleted.
