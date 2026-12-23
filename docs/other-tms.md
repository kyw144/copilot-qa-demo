# Using another test management system

The demo speaks Qase's official MCP tools. If your team uses qTest, Zephyr, TestRail, Xray or another system, this page shows where Qase is built into the flow.

> **A map, not a tested recipe.** This repository has only run with Qase and its offline fixture.

## What you need from your TMS

An MCP server, or an API you put a small MCP server in front of, that can do six things:

| The repository needs to | Qase tool used today |
|---|---|
| read the suite (folder) tree of a project | `qase_project_context` |
| list the cases of a suite, and search cases by text | `qase_list` |
| read one case with all fields, including when it last changed | `qase_get` |
| create a suite under a parent | `qase_suite_create` |
| create several cases in one call and get their ids back in order | `qase_case_bulk_create` |
| change some fields of one case | `qase_case_update` |

qTest SaaS has an official MCP server from Tricentis, and Zephyr one from SmartBear; TestRail and Xray have community servers. Check each against the table above before you choose it.

## Where Qase is written down

Reading and deciding is the model's work, so those places are prose. Writing is code. That split is what keeps the list short.

| Where | What is Qase-specific | What you change |
|---|---|---|
| `.mcp.json`, `config/mcp-servers.json` | the server behind the name `tms` | Point `tms` at your server. Keep the name: skills, hooks and scripts only know `tms`. |
| `config/shared-systems.json` | `readOnlyTools`: the tools that may run without a question; `bareToolPattern`: how the tools are recognised when a client sends their name without the server prefix; `project`: the project the publisher writes to | List your server's read tools. Everything not listed asks a person first, so a wrong list errs on the safe side. |
| `scripts/lib/publish.ts` | the six calls above, with Qase's parameter names (`code`, `suite_id`, `filters`, `fields`, `next_offset`) and what they return (`suites`, `items`, `ids`, `updated_at`, `status: deprecated`) | Rewrite the calls for your tools. `tests/publish.test.ts` describes the behaviour to keep: no duplicates, ids written back, a stop before overwriting someone's change. Point it at a mock or a sandbox of your TMS. |
| `scripts/lib/tms-mapping.ts` | the field mapping: Qase's `severity` next to `priority`, its names for `automation` and `behavior`, `usability` for accessibility cases | Map to your fields. This is the one file that defines the mapping. |
| `.github/skills/cover-story/references/existing-coverage.md` | how to look for existing cases: `qase_project_context`, `qase_list` with `search` and `suite_id`, `qase_get` | Reword for your read tools. |
| `.github/skills/update-coverage/SKILL.md`, `.github/skills/automate-ui-tests/SKILL.md`, `.github/skills/automate-api-tests/SKILL.md` | `qase_get` and the `qase_*` tools by name | Reword. |
| `.github/skills/test-case-review/SKILL.md`, point 8 | `qase_get` and `qase_list` for checking existing cases | Reword. |
| `.github/skills/tms-publishing/SKILL.md` | the table "What a case looks like in the TMS" | Describe your mapping, for the people who read the TMS. |
| `.github/agents/test-case-reviewer.agent.md` | the three TMS read tools in `tools:` | Name your read tools, as `tms/<tool>`. |
| `scripts/lib/flow.ts` | `TMS_READ`, the TMS tools each pipeline step may call | Name your read tools, as `tms(<tool>)`. |
| `.github/copilot-instructions.md` | the project code `SHOPQA` and the word Qase in the systems table | Your project. |
| `mcp-servers/tms-mock/` | the offline test fixture | Keep it until the tests have an offline fixture for your TMS. |

The tests help you find what you missed. `tests/config.test.ts` and `tests/flow.test.ts` compare the read-only list, the reviewer's tools and the pipeline's permissions with the tools the mock servers offer; give them your server's tool list in place of the mock's.

## What stays as it is

- The test-case format, its schema and the validator. The file knows nothing about Qase except the name of the field `tms_id`.
- The approval (`npm run design:approve`) and everything about assumptions, the ticket's version and the review.
- The write guard. It works from the server's name and the read-only list, not from tool names.
- The Jira side.

## Things that differ between systems, to decide early

- **Ids.** A case here is `SHOPQA-12`: a project code and a number. `tmsCaseNumber` in `scripts/lib/test-case-file.ts` reads that form. A TMS with other ids needs that function changed.
- **Retiring.** The publisher marks a case `deprecated` and never deletes. Find your system's word for it.
- **When a case last changed.** The stop before overwriting a tester's edit needs an `updated_at` (or a version number) on a case. Without one, drop that check and say so in your docs.
- **Finding a case again.** After an interrupted run the publisher finds the cases it created by a line in their description, `Source: <KEY>-TC-nn, …`. It needs a text field it may write to and a way to list a folder's cases with that field.
- **Steps.** Cases here carry one step per tested value, each with its own expected result and data. A TMS without per-step data needs the mapping to fold the data into the action.
