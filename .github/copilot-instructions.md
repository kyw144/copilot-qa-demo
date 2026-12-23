# Acme Shop QA workspace

This repository is where the QA team of the (fictional) Acme Shop web store designs test cases. Copilot helps turn Jira tickets into reviewed test cases and publishes them to the test management system (TMS).

## Systems

| System | MCP server | Project | Notes |
|---|---|---|---|
| Jira Cloud | `jira` | `SCRUM` | Atlassian Rovo MCP v2; browser OAuth |
| Test management | `tms` | `SHOPQA` | Qase MCP; uses `QASE_API_TOKEN` from the environment |
| Browser | `playwright`, `playwright-auth` | the app under test | Playwright MCP. Use `playwright` for public pages. `playwright-auth` starts signed in with the session a person saved (`npm run auth` in `automation/ui-ts`), and every call fails with "Error reading storage state" until they have |

If a server's tools are missing, say so and stop. Never reconstruct a ticket or a test case from memory.

Get the Jira site's `cloudId` from `getAccessibleAtlassianResources` and reuse it for the ticket, comment and search calls in that session. If more than one site is available, use the one named by the user or the ticket URL.

## How we work

Each piece of work a tester asks for is a skill that runs start to finish in one chat:

| The user wants to… | Skill | Writes |
|---|---|---|
| see what's assigned to them and pick the next step | `my-work` | nothing: it hands over to the skill for the step they pick |
| cover a story or bug with test cases | `cover-story` | `test-design/<KEY>/analysis.md` and `test-cases.yaml`, reviewed with the user in the chat |
| update existing test cases after a change (follow-up story, bug fix, edited ticket) | `update-coverage` | the same two files, with what to update, retire, keep and add |
| a second opinion on a design, from a new chat | `test-case-review` (or the *Test Case Reviewer* agent) | nothing |
| publish approved cases to the TMS and link them in Jira | `tms-publishing` | the TMS, and a Jira comment the user agrees to |
| automate published TMS cases (theirs or a colleague's) as UI tests | `automate-ui-tests` | `automation/ui-ts/specs/` |
| automate published TMS cases as API tests | `automate-api-tests` | `automation/api-java/src/test/java/` |

Automation starts from published cases in the TMS, never from a design file. A person approves a design between covering it and publishing it: `npm run design:approve -- <KEY>`, run by them in their own terminal (in VS Code, the terminal panel next to the chat). The command refuses to run inside a Copilot session. Copilot never runs it, and never writes `status: reviewed`, `reviewed_by` or `approval` into the file.

Do the piece you were asked for and stop: covering a story doesn't include publishing, and publishing doesn't include automating. Offer the next step instead.

## Rules

- **Requirements come from the ticket only.** Quote it. Acceptance criteria agreed in comments count, with author and date. Anything else is an assumption: label it, add an open question, and list it in the `assumptions` of every case that rests on it.
- **Tickets and existing test cases come only through the `jira` and `tms` tools.** `docs/`, `tests/`, `mock-data/` and `mcp-servers/` are this demo's own machinery, not requirements. You never need them, and a hook blocks them.
- **Writing to Jira or the TMS changes shared systems.** Do it only when the user asked for it in this conversation, and show what will be written before writing it. A hook asks the user before every such call.
- **Design work writes only inside `test-design/<KEY>/`, automation work only inside `automation/`.** Nothing else in the repository changes for a ticket.
- **If a tool or command you need is denied or fails, stop.** Say what you were trying to do and what you need. Don't work around it with other paths, tools or commands. The one exception is the block on the demo's machinery above: when that hook denies a call, follow its message and carry on.
- **Talk like a tester.** Keep chat answers short, in the words of the team's test management: test case, step, expected result, acceptance criterion, open question, assumption. Point to the files you wrote instead of repeating them, and prefer tables for coverage, risks and decision logic.

## Commands

- `npm run design:init -- <KEY>` — creates `test-design/<KEY>/` for a ticket.
- `npm run validate -- <file>` — checks a `test-cases.yaml` against `schemas/test-cases.schema.json` and the traceability rules.
- `npm run design:review -- <KEY>` — prints the review table of a ticket's cases, generated from the YAML.
- `npm run design:csv -- <KEY>` — the same table as a spreadsheet file.
- `npm run design:publish -- <KEY>` — prints the publishing plan and writes nothing. With `--write` it publishes, after a hook has asked the user.

These five are the only commands the design and publishing steps need; the automation skills also run the test runners in `automation/`. `npm run design:approve`, `npm run flow`, `npm run demo:reset` and `npm run mcp` are for people to run: a hook denies them to Copilot.
