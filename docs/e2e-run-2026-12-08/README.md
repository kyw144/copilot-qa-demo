# A recorded run: SCRUM-7 from Jira to published test cases

One ticket from the backlog to the test management system on 2026-12-08, one Copilot CLI session per step, the way a QA would do it in separate chats. Session transcripts are in [sessions/](sessions/).

| | |
|---|---|
| Ticket | SCRUM-7, bug "Sorting by Name (Z - A) puts lowercase product names at the end" (read from the offline Jira fixture) |
| TMS | Real Qase, project SHOPQA |
| Model | DeepSeek V4 Pro (`--model deepseek/deepseek-v4-pro`) |
| Person's steps | approval and the publish write, done by Claude as the person, stamped `Claude (e2e test run)` |
| Result | **SHOPQA-1, SHOPQA-2, SHOPQA-3** in Qase, suite *Catalog* |

## The steps

### 1. What's on me? — `my-work`

```powershell
copilot --model deepseek/deepseek-v4-pro -p "What's on me?" --silent --trust-folder --no-ask-user "--allow-tool=jira(getAccessibleAtlassianResources), jira(atlassianUserInfo), jira(searchJiraIssuesUsingJql), jira(getJiraIssue), jira(listJiraIssueComments), tms(qase_project_context), tms(qase_list), tms(qase_get)"
```

Loaded `my-work` by itself. One JQL search (`assignee = currentUser() AND status != Done`), one `qase_list`. Output: a table of 8 tickets with a next step each, and "start with SCRUM-13 (Highest)". [Transcript](sessions/1-whats-on-me.md)

- **One row was wrong:** SCRUM-14 (cart bug) got "cover SCRUM-12 first", because it has a *relates* link to SCRUM-12. It doesn't change SCRUM-12's behaviour. A link between tickets isn't always a dependency, so check the suggested step before you follow it.

### 2. Cover SCRUM-7 — `cover-story` (6 min)

```powershell
copilot --model deepseek/deepseek-v4-pro -p "Cover SCRUM-7 with test cases." --silent --trust-folder --no-ask-user "--allow-tool=write(test-design/**), shell(npm run), jira(getAccessibleAtlassianResources), jira(getJiraIssue), jira(listJiraIssueComments), jira(searchJiraIssuesUsingJql), tms(qase_project_context), tms(qase_list), tms(qase_get)"
```

Loaded `cover-story`. Read the ticket and its comments, looked for existing cases in Qase (none), ran `design:init`, wrote the two files, ran `validate` and `design:review`. Output: 3 cases for 3 criteria (TC-01 Z–A, TC-02 A–Z, TC-03 price sort unaffected), 4/4/3 steps, verdict *Ready with questions*, 2 open questions (ties like "Apple"/"apple"; the price options' labels), one assumption on TC-03. [Transcript](sessions/2-cover.md) · [analysis](sessions/scrum-7-analysis.md)

- **Made-up catalog:** the preconditions name a seeded catalog ("Wrench" €12.00, "Drill" €39.00, "apple peeler" €20.00) that neither the ticket nor Toolshop has, and in euros where Toolshop shows dollars. Fine as a tester's setup, but an automated test has to check the rule on the products the app really has.
- The analysis header says "Analysed by GitHub Copilot (DeepSeek V4 Pro) for [user name]": the model added the user's name from the environment. The template asks only for the model.

### 3. Second opinion — `test-case-review` (2 min), then a fix round (2 min)

```powershell
copilot --model deepseek/deepseek-v4-pro -p "Review test-design/SCRUM-7/test-cases.yaml against SCRUM-7." --silent --trust-folder --no-ask-user "--allow-tool=jira(getAccessibleAtlassianResources), jira(getJiraIssue), jira(listJiraIssueComments), tms(qase_project_context), tms(qase_list), tms(qase_get)" --deny-tool=write --deny-tool=shell
```

Loaded `test-case-review`, edited nothing. 0 blocking, 1 *should fix* (steps 3–4 of TC-01/TC-02 only re-check the order step 2 already proves), 1 nit (tag TC-02 `smoke` too). It recomputed every expected order and found them right. [Transcript](sessions/3-review.md)

Fix round, in a new session with the same permissions as step 2: [prompt and transcript](sessions/3b-fix.md). It kept one focused check per case (the reviewer's second option), so each still has the 3 steps an e2e case needs, and tagged TC-02.

- The reviewer's first option (fold everything into step 2) would have left 2-step cases, which the validator warns about. The fixing session noticed and took the other option.
- The reviewer also tried `qql_search`, which wasn't on this session's allow-list. It was refused, and the reviewer used `qase_list` instead.

### 4. Approve — a person

```powershell
npm run design:approve -- SCRUM-7 --by "Claude (e2e test run)"
```

`status: reviewed`, with the name and a hash of the content. [Output](sessions/4-approve.out.txt)

### 5. Publish — `tms-publishing`, then the person's write

```powershell
copilot --model deepseek/deepseek-v4-pro -p "Publish SCRUM-7." --silent --trust-folder --no-ask-user "--allow-tool=shell(npm run), jira(getAccessibleAtlassianResources), jira(getJiraIssue), jira(listJiraIssueComments), tms(qase_project_context), tms(qase_list), tms(qase_get)"
```

Loaded `tms-publishing`, ran the plan (3 to create in *SHOPQA › Catalog*), then tried `npm run design:publish -- SCRUM-7 --write`: **denied by the hook**, as it should be when nobody can click Allow. The session ended there, because the model account had run out of credit. [Transcript](sessions/5-publish-chat.md)

The write, run by the person:

```powershell
npm run design:publish -- SCRUM-7 --write
```

**SHOPQA-1, SHOPQA-2, SHOPQA-3 created in real Qase**, suite *Catalog* created, ids written back, file `published`. The Jira comment was printed, not posted (that needs the user's yes in a chat). [Output](sessions/5-publish-write.out.txt) · [published file](sessions/scrum-7-test-cases.published.yaml)

- **What the real service showed:** planning a second time [failed](sessions/5-publish-replan.out.txt), because Qase returns some fields as numbers and tags as objects, where the offline fixture returns text. The publisher now reads both, and `tests/publish.test.ts` covers it. A fixture never replaces one run against the real system.

## The same flow, for you to run

In VS Code (Copilot Chat) or the Copilot CLI, from the repository root. A new chat for each prompt, as a colleague would.

**Once:** follow the [setup in the main README](../../README.md#setup) and connect your own accounts as in [Jira Cloud and Qase setup](../real-tools.md). `npm run doctor` says what is missing. For the UI tests, set `$env:PLAYWRIGHT_CHANNEL = "chrome"` in the terminal that starts VS Code or `copilot`, or install Playwright's own Chromium.

**Then:**

| # | Where | What you type | What you do with the answer |
|---|---|---|---|
| 1 | chat | `What's on me?` | Pick a ticket. For the whole flow including automation, SCRUM-7 (its feature exists in Toolshop). |
| 2 | chat | `Cover SCRUM-7 with test cases.` | Read the table, the assumptions and the open questions. Ask for changes in the same chat. |
| 3 | new chat, **Test Case Reviewer** agent | `Review test-design/SCRUM-7/test-cases.yaml against SCRUM-7.` | Copy the findings you agree with. |
| 4 | the chat from step 2 | `Fix these review findings: …` (paste them) | Check the table again. |
| 5 | terminal | `npm run design:approve -- SCRUM-7` | Only after checking every amount and assumption yourself. |
| 6 | chat | `Publish SCRUM-7.` | Read the plan, click **Allow** for the write, then **Allow** (or not) for the Jira comment. |
| 7 | chat | `Automate the SCRUM-7 test cases as Playwright tests.` | Read the report table. It offers to mark passed cases as automated in the TMS: **Allow** if you agree. |
