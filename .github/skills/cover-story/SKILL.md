---
name: cover-story
description: Designs the test cases for a Jira story or bug. Reads the ticket with its comments, subtasks, linked tickets and parent epic, checks which test cases the test management system already has, writes the test analysis and the test cases into test-design/<KEY>/, checks them, and goes through them with the user in the chat until they are ready for a person to approve. Use when the user gives a Jira key and asks to cover it with test cases, test it, analyse it, design or write test cases for it, says what to test for it, or asks to fix the findings of a review of its design. For a change to behaviour that already has published test cases, use update-coverage.
---

# Cover a story with test cases

The user gives you a Jira key. They get `test-design/<KEY>/analysis.md` and `test-design/<KEY>/test-cases.yaml`, gone through with them in this chat and ready for them to approve. Steps 1–4 are yours; step 5 is a conversation with them.

Read each file below when its step comes, not from memory: they are short, and the details matter.

## 1. Analyse the ticket

1. Follow [references/analysis.md](references/analysis.md): the ticket, its comments, subtasks, linked tickets and parent epic, then what the test management system already has ([references/existing-coverage.md](references/existing-coverage.md)).
2. Run `npm run design:init -- <KEY>` (it creates the folder) and write `test-design/<KEY>/analysis.md` from [assets/analysis-template.md](assets/analysis-template.md).

If the verdict is **Not ready**, stop here. Show in the chat the open questions, the measurable acceptance criteria you propose and the exploratory test charters. Write no test cases and don't run `npm run design:review` (there is nothing for it to show). Offer to draft a Jira comment with the questions.

## 2. Design the cases

1. Read [references/test-design.md](references/test-design.md). For every rule, go through its table *Pick the values* and write down the steps it gives; open the technique's reference page for a rule that is more than a single limit or list.
2. Write `test-design/<KEY>/test-cases.yaml` in the format of `.github/instructions/test-cases.instructions.md`. A small complete example: [assets/example-test-cases.yaml](assets/example-test-cases.yaml).

Two rules shape every case: one case per acceptance criterion, with the chosen values as its steps; and each case starts the way a user gets to the feature, with expected results that say what the ticket says and nothing it doesn't.

## 3. Check your own work before you show it

1. Run `npm run validate -- test-design/<KEY>/test-cases.yaml`. Fix every error, and every warning or say why not.
2. Go through *Check before you show it* at the end of [references/test-design.md](references/test-design.md), item by item, and fix what fails.

## 4. Show it

1. Run `npm run design:review -- <KEY>` and paste what it prints unchanged: the table, and the assumptions below it. It is generated from the file, so it can't drop or reword a case.
2. Below it, briefly: the verdict, the techniques used, the open questions with their numbers, and the sources you couldn't read (for example "no tool shows pull requests").
3. Ask the user to read the cases and say what to change. Offer: change, add or drop a case; answer an open question; an independent review in a new chat ("Review test-design/<KEY>/test-cases.yaml against <KEY>.", or the *Test Case Reviewer* agent); a spreadsheet with `npm run design:csv -- <KEY>`.

## 5. Go through it with the user

Stay in this chat until the user is satisfied:

- **A correction:** edit the file (case ids stay as they are, new cases go at the end), validate, and show the table again.
- **An answered open question:** write the answer into the analysis with who gave it, take the assumption out of every case that named it, and fix the expected results that rested on it.
- **A file that is already `reviewed` or `published`:** set `status: draft` first and tell the user: the approval covered the old content and ends with the change.
- **"Looks good":** tell them how to approve it: they run `npm run design:approve -- <KEY>` in their own terminal (in VS Code, the terminal panel next to this chat). Approving is theirs alone; you can't run it.
- **After the approval:** offer to publish ("Publish <KEY>.") and to automate the automation candidates. Start neither unasked.

## Boundaries

- Write only inside `test-design/<KEY>/`.
- Nothing goes to Jira or the TMS in this skill. The one exception is a Jira comment with the open questions: draft it, show it, and post it with `addOrEditJiraIssueComment` only when the user says so.
