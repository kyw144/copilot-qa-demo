# Analysing a ticket

The analysis is the foundation of the test design: if it is wrong or incomplete, every test case built on it is too. Be thorough, quote the ticket, and never invent requirements.

## 1. Read everything the ticket has

| Source | How | Why |
|---|---|---|
| The ticket | `getJiraIssue` with `fields: ["*all"]` | description, status, links, parent, attachments, custom fields |
| Its comments | `listJiraIssueComments`, **always** | `getJiraIssue` has no comment bodies. Product owners add or change criteria in comments; developers explain how a rule is computed, the fix and its side effects |
| Its subtasks | `searchJiraIssuesUsingJql` with `parent = <KEY>` | a subtask often holds a rule or an edge case the story doesn't repeat (an API change, a migration, a message text) |
| Linked tickets and the parent epic | `getJiraIssue` on each, once; don't go further than one level | context, and the tickets whose test cases this one may change |
| Development work (pull requests, branches, commits) | only if a tool offers it: Jira development information, or a GitHub/GitLab MCP server | what changed in the code shows where to test harder. Never a requirement |

- Pass the site's `cloudId` to these Jira calls; get it once from `getAccessibleAtlassianResources`.
- **Say what you couldn't read.** The analysis lists each source above as read, empty, or not available ("Pull requests: no tool shows them in this workspace"), so a reader knows what the coverage was not based on.

## 2. Find existing coverage

Follow [existing-coverage.md](existing-coverage.md): what the test management system already has for this ticket, its links and its parent, and for each case whether this ticket updates, retires or keeps it.

## 3. Extract

- **Acceptance criteria:** number them AC-1…AC-n in the order of the description. A criterion agreed in a comment or a subtask is a requirement: add it as AC-(n+1)… with its source (author or key, and date).
- **Bugs:** the expected result becomes AC-1; the fix described in comments and the side effects it mentions become further criteria (e.g. "negative quantities are no longer accepted").
- **Business rules and test data:** tables, limits, formats, messages (quoted exactly), out-of-scope items. A developer's note on how a rule is computed (what counts towards a limit, what is left out) is a business rule too: quote it here, with author and date.
- **Technical notes:** endpoints, status codes and error codes. They go into expected results, and they allow cheaper API-level checks.
- **Context:** actors and roles, entry points, states, integrations (email, payment), non-functional requirements (security, accessibility, performance).
- **User journeys:** how a user gets to the feature and what they do before and after it (browse → cart → checkout → pay). The test cases start from these paths, so name them.

## 4. Assess testability

Turn every hit of this list into an open question:

- vague words without a measure: *fast, relevant, user-friendly, handle, etc.*;
- limits without inclusive/exclusive (*within 30 minutes*, *up to 5*);
- missing error behaviour, messages, roles or permissions;
- a choice offered to the user (a confirmation, Cancel) with only one of its answers described;
- contradictions between description, comments, subtasks and technical notes;
- rules that the ticket's own data cannot reach (e.g. a floor no listed code can hit);
- missing non-functional requirements for risky areas (accounts, payments, personal data).

Verdict:

- **Ready**: test cases can be designed now.
- **Ready with questions**: design the cases. Where a case has to assume an answer to have an expected result, the analysis lists the assumption and the case names it in its `assumptions`.
- **Not ready**: the criteria can't be tested as written (no measure, no expected behaviour). Design no cases. Propose measurable acceptance criteria and 2–4 exploratory test charters instead.

## 5. Risks

List the top risks (impact × likelihood): money, security and privacy, data integrity, legal and accessibility obligations, high-traffic paths. Say which cases or checks address each one.

## 6. Write the analysis

Write `test-design/<KEY>/analysis.md` from [../assets/analysis-template.md](../assets/analysis-template.md), every section in its order. Label every assumption as an assumption and pair it with an open question ("see open question 2"). Once the cases exist, each open question names the cases it affects by id ("affects <KEY>-TC-03").
