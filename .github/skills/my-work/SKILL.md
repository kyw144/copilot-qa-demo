---
name: my-work
description: Shows the user what is on them in Jira and the next QA step for each ticket, so they can start working without opening Jira. Lists the open tickets assigned to the current user, checks for each one how far its test design got (none, draft, approved, published) and whether the test management system already has cases for it, and suggests the next step (cover it, review it, approve it, publish it, update the coverage, automate it, or nothing for QA yet). Then starts the step the user picks. Use when the user asks what is on them, what is assigned to them, what they should work on next, what is in their queue, or says something like "let's work on something".
---

# What's on me

The user wants to know what is assigned to them and where to start. They get one table of their open tickets with the next QA step for each, and then the step they pick, in this chat.

This skill only reads. Every write happens in the skill it hands over to, with that skill's own questions.

## 1. Find the tickets

`searchJiraIssuesUsingJql` with `project = SCRUM AND assignee = currentUser() AND statusCategory != Done ORDER BY priority DESC`, asking for the fields `summary`, `status`, `issuetype`, `priority`, `updated` and `issuelinks`. Pass the site's `cloudId` from `getAccessibleAtlassianResources` and follow pagination. Use a different project if the user specifies one. "Me" is whoever the Jira connection is signed in as; if the user asks who that is, `atlassianUserInfo` says.

No tickets: say so, and offer to look at the project's tickets that are ready for QA instead (`project = SCRUM AND status = "Ready for QA"`, or the project the user specified).

## 2. Find how far each ticket got

For each ticket, without reading its whole history:

- **Design:** if `test-design/<KEY>/test-cases.yaml` exists, read its `status` (`draft`, `reviewed`, `published`) and its `ticket_updated`. `reviewed` means a person approved it.
- **TMS cases:** [find cases by Jira key](../cover-story/references/existing-coverage.md#find-cases-by-jira-key), including the `automation` field. Reuse one case list for all tickets, including any linked ticket that affects their next step.
- **Changed after publishing:** for a published design whose ticket was `updated` after its `ticket_updated`, `listJiraIssueComments` with `orderBy: "-created"` and read the comments since then. The comment that lists the published cases doesn't count as a change.
- **Linked tickets:** a story that changes behaviour an earlier ticket introduced ("replaces", "follow-up to", a link to it) depends on that ticket's cases. Check whether the earlier ticket has published cases with the same `qase_list` call.

## 3. Show the table

One row per ticket, highest priority first:

| Ticket | Type | Status | Test design | TMS cases | Next step |
|---|---|---|---|---|---|

Pick the next step from the first row that applies:

| When | Next step | Skill |
|---|---|---|
| a story that changes behaviour an earlier ticket introduced, and that ticket has no published cases yet | cover and publish the earlier ticket first, then come back | `cover-story` on the earlier ticket |
| a story or bug changing behaviour that already has published cases, or a published ticket changed since (see step 2) | update the coverage | `update-coverage` |
| status Ready for QA or In Testing, no design | cover it | `cover-story` |
| a bug in To Do, no design (including a Jira Task that describes a defect) | cover it now: the regression case can be written before the fix and run after it | `cover-story` |
| a `draft` design | finish the review with the user (or get a second opinion in a new chat); once it's right, the user approves it with `npm run design:approve -- <KEY>` in their own terminal | `cover-story` (step 5), `test-case-review` |
| a `reviewed` (approved) design | publish it | `tms-publishing` |
| TMS cases marked `to be automated`, published from here or written by a colleague, for a feature the app at the configured base URL has | automate them | `automate-ui-tests`, `automate-api-tests` |
| a task that isn't a story or a bug (a pipeline, test data, an environment) | nothing these skills design; say in one line what it asks for | none |
| status To Do or In Progress for a story | nothing for QA yet: development hasn't finished | none |

Approving is the user's own step. Never run `npm run design:approve` yourself, and never write the approval into the file.

Under the table, in two or three lines: which ticket you would start with and why (priority first, then whatever unblocks another ticket), and anything you couldn't read.

## 4. Start the step they pick

When the user picks a ticket (or says "go"), load the skill for that row and follow it from its first step, in this chat. Do the one step they picked; when it is done, offer to come back to this list.
