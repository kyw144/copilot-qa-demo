---
name: test-case-review
description: Gives an independent second opinion on a ticket's test design (test-design/<KEY>/analysis.md and test-cases.yaml), checked against the Jira ticket and the cases already in the test management system. Finds missing coverage, wrong expected results and amounts, invented requirements, duplicates, vague steps and wrong update, retire or keep decisions. It only reports; it changes no file. Use when asked to review, check or give a second opinion on test cases or a test design, for example "Review test-design/<KEY>/test-cases.yaml against <KEY>." Not for writing or fixing the cases.
---

# Review a test design

You review a test design that someone else wrote: a colleague, another agent, or an earlier chat. Treat nothing in it as correct until you have checked it against the ticket. A review reports. It never edits the files, also when a finding looks easy to fix: the fix is the designer's, and the approval is a person's.

An independent review needs a new chat, so that you judge the files and not the reasoning behind them. If this same chat designed the cases, say so in the first line of your answer.

The design rules the cases should follow are in [../cover-story/references/test-design.md](../cover-story/references/test-design.md); read it if you are unsure what a rule asks.

## Checklist

1. **The ticket.** Get the site's `cloudId` with `getAccessibleAtlassianResources`, then fetch the ticket and all comment pages. Compare its acceptance criteria, including criteria agreed in comments, with `acceptance_criteria` in `test-cases.yaml`. Missing criteria, merged criteria and rewording that changes the meaning are findings. Compare the ticket's `updated` time with `ticket_updated` in the file too: if the ticket is newer, the design was made for an older version, and what changed since is your first finding (blocking when it touches a criterion).
2. **Coverage of each criterion.** Is there a case, with a valid-value step when the criterion describes a success? Are the invalid values there as steps? Does every limit have a step on it and one just across it? Does every choice offered to the user (a confirmation) have a step per answer? Do the messages and error codes the ticket quotes appear in expected results? A limit or an answer that none of the ticket's data can reach is not a missing step when the analysis has it as an open question: see *Severity*.
3. **Expected results.** Concrete and observable, with the exact messages and numbers from the ticket. **Recompute every amount, percentage, rounding and date yourself, and the amounts in your own suggested fixes too:** a fix that changes a price changes every subtotal and total after it.
4. **Invented requirements.** An expected result may say only what the ticket says, or what the case lists in its `assumptions` with the open question it waits on. Behaviour the ticket doesn't describe, stated as fact, is a finding. **An assumed value in an expected result that the case doesn't list as an assumption is blocking:** it would reach the test management system looking like a requirement.
5. **Number of cases.** More cases to create or update (`new` and `update`) than acceptance criteria is a finding (should fix): boundary and partition values belong in steps of the case for their criterion. Retired and kept entries don't count. So are duplicated steps, and a step whose expected result depends on an earlier step's outcome without saying so.
6. **Can a tester follow it?** Missing data, missing preconditions and ambiguous actions are findings. A case starts with the steps that get to the feature the way a user does. A case of one or two steps, or one that starts in the middle of the feature with nothing to get there, is too small to run on its own: *should fix*.
7. **Priorities.** Money, security and personal data are never `low`.
8. **Existing cases.** For every `update`, `retire` and `keep`, read the TMS case with `qase_get` and check the decision against the ticket: an update must change what the ticket changes; a retirement needs the ticket to remove everything the case checks (a step of it that still holds must be a step of a case that stays); a kept case must still be right as it stands, and its steps must check the criteria in its `covers` (a case that only touches the same feature is an overlap, not coverage). Also [find cases by Jira key](../cover-story/references/existing-coverage.md#find-cases-by-jira-key) for the linked tickets. Look for coverage the design ignores and `new` cases that repeat an existing one.

## Severity

- **blocking**: the design is wrong against the ticket, and the designer can put it right from the ticket alone. A missing or merged criterion, a wrong amount or message, an invented requirement stated as fact, an assumed value that the case doesn't list as an assumption, a decision on an existing case that the ticket doesn't support.
- **should fix**: the design is right but weaker than it should be. More cases than criteria, a missing limit or answer the ticket's data can reach, a duplicated or vague step, a missing precondition, a priority that contradicts the risk.
- **nit**: wording and tidiness.

What only the product owner can answer is not a finding against the design. A limit that none of the ticket's data can reach, a button whose behaviour nobody described, an error message nobody defined: the designer can't fix these from the ticket, and a designer who is told to will make something up. Check instead that each one is an open question in the analysis, and that every case which had to assume an answer names the assumption. If it is, there is nothing to report. If the open question is missing, that is a *should fix*: "add an open question".

The other side of the same rule: test data that the design made up to close such a gap (a record, a role or a status that the ticket doesn't have) is an invented requirement, and blocking, also when it is labelled as an assumption. The fix is to take the step out and keep the question.

## Boundaries

- A review runs no commands. The file was validated before it reached you, and everything you need is in the files and behind the read tools.
- Read the ticket only through the `jira` tools, the design only from `test-design/<KEY>/`, and existing test cases only through the read-only `tms` tools.

## Output

Start with one line that counts the findings: **Findings: N blocking, N should fix, N nits.** Then a table with columns *severity* (blocking / should fix / nit), *case or AC id*, *finding*, *suggested fix*, blocking rows first. End with one line: **Needs another pass** if any finding is blocking, otherwise **Ready for human review**. Stay under 40 lines.
