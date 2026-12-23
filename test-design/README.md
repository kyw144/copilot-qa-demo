# Test designs

Copilot writes here, one folder per Jira ticket:

```text
test-design/SCRUM-12/
  analysis.md        testability analysis: criteria, rules, risks, open questions, assumptions
  test-cases.yaml    the test cases (schema: schemas/test-cases.schema.json)
  review.md          the independent review, when the design came through `npm run flow`
```

Lifecycle of `test-cases.yaml`, set in its `status` field:

1. `draft` — written by Copilot with the analysis and design skills.
2. `reviewed` — a person read the cases and approved them with `npm run design:approve -- <KEY>`. The command writes `status`, `reviewed_by` and an `approval` stamp: the time, and a hash of the content. `npm run validate` rejects a reviewed or published file whose content no longer matches its stamp, so typing `status: reviewed` approves nothing, and a change after the approval takes it away. Copilot can't run the command: a hook denies it.
3. `published` — `npm run design:publish -- <KEY> --write` pushed the cases to the test management system and wrote each case's `tms_id` back. Without `--write` it prints its plan and writes nothing.

To change an approved or published file, set `status: draft` (Copilot does that when you ask it for a change), edit, approve again, publish again: the publisher updates the cases it created and creates nothing twice.

What a case assumes because the ticket doesn't say (a shipping fee, what Cancel does) is listed in its `assumptions`. Those lines go into the TMS case, marked as assumptions, until the question is answered and the case is updated.

A follow-up story can also change cases that are already in the TMS. Each case then has an `action`: `new` (create it), `update` (change the existing case `tms_id`), `retire` (mark `tms_id` deprecated) or `keep` (it still covers a criterion as it is). The analysis finds those cases through the TMS tools and explains each decision under *Existing coverage* in the analysis.

For the review, `npm run design:review -- <KEY>` prints a short table of the cases (Copilot pastes it into the chat after designing), and `npm run design:csv -- <KEY>` writes `test-cases.csv` for anyone who prefers a spreadsheet. Add `--semicolon` if Excel shows everything in one column. The CSV is a read-only view: changes go into the YAML.

`npm run design:init -- <KEY>` creates a ticket's folder; Copilot runs it itself, because its file tool can't create folders. `npm run validate` checks every file here. `npm run demo:reset -- --all` deletes the generated folders.
