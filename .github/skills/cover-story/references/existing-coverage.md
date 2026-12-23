# Existing coverage in the test management system

A new ticket usually touches behaviour that older tickets already have test cases for. Those cases get updated or retired, not duplicated. Look before you design.

## Find the cases

Traceability runs both ways: a published case names its source ticket in its description (`Source: <KEY>-TC-nn …`) and carries the ticket key as a tag, and the Jira ticket has a comment listing the published case ids.

1. `qase_project_context` with the project code (`SHOPQA`): the suite tree. Pick the suite these cases belong in; it may already exist.
2. [Find cases by Jira key](#find-cases-by-jira-key) for the ticket, its linked issues, subtasks and parent. Also list the target suite (`filters: { "suite_id": <id>, "status": "actual" }`) for older cases with no Jira tag that may cover the same behaviour.
3. `qase_get` each case that could be affected, to read its steps. Keep the `updated_at` it returns: an `update` or `retire` entry records it as `tms_updated_at`.

If the TMS tools are not available, stop: without them you can't tell what already exists, and a second set of cases for the same behaviour is worse than none.

### Find cases by Jira key

Use any explicit Qase case IDs in a ticket's comments. To find cases by tag, page through `qase_list` with `entity: "case"`, `code: "SHOPQA"`, `filters: { "status": "actual" }`, and `limit: 100`. Request `id`, `title`, `tags` and any fields the workflow needs. Follow `next_offset` until it is `null`. Keep exact matches on the tag's `title` (or the tag itself if returned as a string). Reuse the list for all Jira keys in the same project: Qase text search does not reliably find Jira keys in tags.

## Decide, from what the ticket says

| Decision | When |
|---|---|
| **update** | the ticket changes the behaviour the case checks, or adds a variant of it: the same control, message or flow in a new state (Remove on an inactive code, an announcement for a new notice). The variant becomes a step of that case, not a new case beside it |
| **retire** | the ticket removes everything the case checks. If one of its steps still holds, it's an `update` instead, or that step moves into the case that takes its place |
| **keep** | the case still holds as it is, and its steps check one of this ticket's criteria as the ticket words it: the same rule, the same values or messages |
| leave out | unrelated cases |

An overlap you aren't sure about is an open question, not a decision: list the case under *Existing coverage* in the analysis with "unclear" and the question, and give it no entry in `test-cases.yaml`. A case that only touches the same feature (another way to apply a code, an older flow) is such an overlap, not a `keep`: claiming it covers a criterion would hide a gap.

The decisions become `update`, `retire` and `keep` entries in `test-cases.yaml`, in the format of `.github/instructions/test-cases.instructions.md`, and the table under *Existing coverage* in the analysis says why for each. Everything else the ticket needs is `new`.
