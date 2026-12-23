---
name: tms-publishing
description: Publishes approved test cases from test-design/<KEY>/test-cases.yaml to Qase with the repository's publishing command (npm run design:publish). It writes case ids back into the file and drafts a comment linking them to Jira. Use when the user asks to publish, push, sync, upload or export test cases to the TMS or to Qase, or to link published cases back to Jira.
---

# Publish test cases to the test management system

Publishing writes to a shared system that the whole team relies on, and it has to come out the same every time. So a script does it, not you: `npm run design:publish` maps the fields, finds what is already there, never creates a case twice, and stops before it overwrites something a tester changed. Your part is to run it, show what it says, and leave the decisions to the user.

## Steps

1. **The plan.** Run `npm run design:publish -- <KEY>`. It only reads. The script cannot reuse the editor's Jira OAuth session. If it reports that it couldn't check Jira, use the signed-in Jira tools to read the ticket and compare its `updated` timestamp with `ticket_updated` in the design. If Jira is newer, read the comments and identify the change before publishing. A comment from the publisher that only lists case ids is not a requirements change; if Jira can't be read or you can't tell whether the requirements changed, say so and leave the plan read-only. Show the plan and the result of the Jira check.
2. **If the plan says "Not published. A person decides"**, stop there. Say in a sentence what each point means and what the user can do, and do nothing about it yourself:
   - *the file is a draft*, or *nobody approved this file*: a person approves a design by running `npm run design:approve -- <KEY>` in their own terminal. Approving is theirs alone; you can't run it.
   - *the file changed after … approved it*: the new content needs a new approval, with the same command.
   - *the ticket was updated after the version this design is based on*: read the ticket and its comments again and say what changed since `ticket_updated`, and which cases it touches. The user then asks for a redesign, or publishes with `--accept-ticket-change`.
   - *a TMS case was changed after this file last saw it*, *is deprecated*, or *can't be read*: read that case with `qase_get` and say how it differs from the file. The user decides between a redesign and `--overwrite-tms-changes`.
3. **Publish.** When the plan has no such point, run `npm run design:publish -- <KEY> --write`. A hook asks the user to confirm. Where nobody can answer, the command is refused: then give the user the command to run themselves.
4. **Show the result** as printed: what was created, updated, retired and kept, with ids, and anything that failed. If something failed, the file stays `reviewed`, and running the same command again finishes the job without duplicates.
5. **Link back to Jira.** The result ends with a comment for the ticket. Show it, and post it with `addOrEditJiraIssueComment` once the user agrees, passing the site's `cloudId` from `getAccessibleAtlassianResources`. Post it as printed, first line included: the publisher knows its own comment by that line, and so doesn't take it for a change to the requirements the next time. In a run where nobody can answer, leave it as a draft in your report.
6. **Point out overlaps.** The script lists cases with the same title that it didn't write. If the analysis names other older cases that cover the same behaviour (a legacy case in a parent suite), mention those too and suggest updating them with the `update-coverage` skill. Don't change them unless asked.

## Boundaries

- Don't write to the TMS with the `qase_*` tools yourself, also not to fix up a case after publishing. To change a published case, change the file, have it approved, and publish again.
- Never delete cases, suites or runs.

## What a case looks like in the TMS

The mapping is code (`scripts/lib/tms-mapping.ts`). What a reader of the TMS should know:

| In the file | In the TMS |
|---|---|
| `objective` and the case id | `description`: `Objective: …`, then `Source: <KEY>-TC-nn, test-design/<KEY>/test-cases.yaml (Jira <KEY>)` |
| `assumptions` | one line each in the description, `Assumed, not in <KEY>: …`, and the tag `has-assumptions` |
| `preconditions`, `test_data` | `preconditions`: one bullet each, then `Test data:` with one bullet per value |
| `priority` critical / high / medium / low | `priority` high / high / medium / low and `severity` critical / major / normal / minor (Qase has no critical priority) |
| `type: accessibility` | `type: usability` plus the tag `accessibility` |
| `behavior: mixed` | `not set` |
| `automation` candidate / not-suitable / automated | `to be automated` / `manual` / `automated` |
| `tags` | the tags, plus the Jira key |
| an `update` or a `retire` | a line `Updated for <KEY>: <reason>` or `Retired for <KEY>: <reason>` in the description. A retired case is `deprecated`, never deleted |

A case that exists already keeps what others added to it: lines in its description and tags that the file doesn't know stay.
