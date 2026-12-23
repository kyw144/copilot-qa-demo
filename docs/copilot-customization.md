# Copilot customization in this repository

Which Copilot feature does what in this repository, and how VS Code, the Copilot CLI and JetBrains support it. Written against VS Code 1.148, Copilot CLI 1.0.119 and Copilot for JetBrains 1.22, from the pages under [Official references](#official-references); the JetBrains details are the least certain. For the words themselves, see the [glossary](glossary.md).

**One runtime, one set of files.** New chat sessions in VS Code run on the *Copilot harness* by default, built on the same runtime as the Copilot CLI. The older *Local* harness is hidden unless you turn on experimental settings, and it will be removed by February 2027. JetBrains IDEs also offer the runtime as their *Copilot CLI* agent. All three read the same files, which is why this repository has a single `.github/` setup and a single `.mcp.json`.

## The building blocks

| Feature | Files | When it is used | What we use it for |
|---|---|---|---|
| Repository instructions | `.github/copilot-instructions.md` | Every request in this repository | Systems, workflow, the rule "never write to Jira or the TMS unasked" |
| Path-specific instructions | `.github/instructions/*.instructions.md` with `applyTo` globs | When Copilot works on a matching file | Format rules for `test-cases.yaml` and `analysis.md`; coding rules for Java and Playwright tests; rules for build files |
| Personal instructions | `~/.copilot/copilot-instructions.md`; JetBrains' own chat agent reads `global-copilot-instructions.md` | Every request, in every repository | One engineer's preferences, installed by `npm run global:install` |
| Agent skills | `.github/skills/<name>/SKILL.md` + `references/`, `assets/` | The description is read up front. The body loads when a request matches it, or when called as `/name`. Linked files load only when the body points to them. | Seven pieces of work: `my-work`, `cover-story`, `update-coverage`, `test-case-review`, `tms-publishing`, `automate-ui-tests`, `automate-api-tests`. The analysis method and the design techniques are reference files of `cover-story` |
| Custom agents | `.github/agents/<id>.agent.md` | Picked in the agent dropdown, `/agent` or `--agent=<id>`, or delegated to as a subagent | One persona, the read-only reviewer |
| Subagents | an agent whose `tools` include `agent` (the runtime's `task` tool) | When an agent delegates a task; the subagent starts with a fresh context | Not used here: the chain is a script, see *Design choices* |
| Headless sessions | `copilot -p "…"` with `--allow-tool` and `--deny-tool` | From a script or a CI job, with no chat | `npm run flow`: one session per step, each with that step's permissions |
| MCP servers | `.mcp.json` (`mcpServers`); user level `~/.copilot/mcp-config.json` | Started by Copilot for the workspace (after you trust the folder) | Jira and the TMS (`jira`, `tms`), and a browser (`playwright`, `playwright-auth`) |
| Hooks | `.github/hooks/*.json` + scripts | On agent events such as `preToolUse` and `postToolUse` | Validation after edits; a confirmation before every write to Jira or the TMS; the commands that are a person's to run; a block on the demo's own files |

### Frontmatter used here

- **Skills:** `name` (must equal the folder name: lowercase letters, digits and hyphens) and `description` (what the skill does *and when to use it*, at most 1024 characters).
- **Agents:** `name`, `description` (required) and `tools`.
  - `tools` takes the aliases `read`, `edit`, `search`, `execute`, `agent`, `todo` and `web`.
  - MCP tools are written `server/tool` or `server/*`, where *server* is the key in `.mcp.json`.
  - Unknown tool names are ignored, not rejected. `tests/config.test.ts` therefore checks that every `jira/…` and `tms/…` entry exists on the server.
- **Path-specific instructions:** `applyTo` (comma-separated globs), plus optional `name` and `description`.

## Support by surface

| Feature | VS Code (Copilot harness) | Copilot CLI | JetBrains (least certain) |
|---|---|---|---|
| Repository and path-specific instructions | ✓ | ✓ | ✓ |
| Personal instructions (`~/.copilot/`) | ✓ | ✓ | ✓ via the Copilot CLI agent; the chat agent uses its own file |
| Agent skills | ✓ | ✓ | ✓ (GA since 2026-06) |
| Custom agents and subagents | ✓ | ✓ | ✓ |
| MCP from `.mcp.json` | ✓ | ✓ (also `.github/mcp.json`) | ✓ via the Copilot CLI agent; the chat agent has its own MCP settings |
| Hooks from `.github/hooks/` | Preview | ✓ | ✓ |

According to the plugin page, JetBrains needs IntelliJ IDEA 2025.3 or later for the current plugin (1.22 dropped 2025.2). According to GitHub's plans page, Copilot Free includes the CLI, agent mode and MCP.

## Legacy formats this repository deliberately avoids

| Legacy | Status | Instead |
|---|---|---|
| Prompt files (`.github/prompts/*.prompt.md`) | Only VS Code's deprecated *Local* harness (removed in February 2027) and JetBrains' chat agent; not the CLI | Skills — they are slash commands too |
| Agent `handoffs` (buttons that switch agent) and the `agents` allow-list | Local harness only; the Copilot harness doesn't accept these fields | Skills a person runs one after another, or a script that starts one session per step |
| `.vscode/mcp.json` (`servers`, `inputs`) | Local-harness format. The CLI does not read it. VS Code forwards eligible entries to Copilot sessions, but not servers that use `${input:…}`, and the docs advise against keeping both files active | `.mcp.json` with `mcpServers`, and secrets from environment variables (`${QASE_API_TOKEN}`) |
| `infer` in agent frontmatter | Deprecated | `disable-model-invocation` and `user-invocable` |

## Design choices

- **The mocks mirror real tool surfaces.**
  - The Jira mock exposes the primary Jira tools of Atlassian's Rovo MCP server v2: `getJiraIssue`, `listJiraIssueComments`, `searchJiraIssuesUsingJql`, `addOrEditJiraIssueComment`, `transitionJiraIssue`, plus `getAccessibleAtlassianResources`.
  - The TMS mock exposes a subset of `@qase/mcp-server` 3.x: `qase_project_context`, `qase_list`, `qase_get`, `qase_suite_create`, `qase_case_create`, `qase_case_bulk_create`, `qase_case_update` and `qase_run_create`.
  - The skills only know the server names `jira` and `tms`. What those names point to is one entry each in `.mcp.json`; see [real-tools.md](real-tools.md).
- **The work is in skills; what must hold for everyone is code.** A team does this work, not one person. An agent fixes one way of working for everyone who picks it; a skill is a step each person combines their own way, in any chat, in any order, or by its `/name`. So every piece of work is a skill: covering a story, updating coverage, reviewing, publishing, automating. The rules nobody may skip can't sit in an agent's tool list then, because nobody has to pick that agent. They are code that runs for every call: the write guard, the validation after edits, and the validator.
- **One agent is left, for what a skill can't give.** A skill can't take tools away, and it can't give a fresh context. The *Test Case Reviewer* agent has both: tools that only read, and a clean start, so it judges the files rather than the reasoning behind them. Its know-how is the `test-case-review` skill, which works in a plain chat too; `tests/config.test.ts` checks its tool list. Agents whose instructions only said "follow the skill" add nothing over the skill, so there are none.
- **A chain of steps is a script, not an agent that delegates.** `npm run flow -- <KEY>` starts one headless Copilot session per step: design, review, one fix round, a second review, then it stops for the human.
  - Each session gets that step's permissions on its command line: the review is denied every edit and every shell command (`--deny-tool`, which wins over any allow), and the other steps may edit only `test-design/**` and run only the project's npm scripts. `tests/flow.test.ts` checks these lists.
  - The hand-off is files. The review lands in `test-design/<KEY>/review.md`, and the script decides what runs next from the files and the review's count line, never from what a model says it did.
  - Why not an orchestrator agent: an agent that may delegate can also start the runtime's built-in general-purpose agent, which no agent file limits, and an orchestrator only sees a subagent's last message, so a review that was cut off loses its findings on the way. The Copilot harness has no allow-list for delegation: the `agents` field is Local-harness only.
- **The model decides what to test; code does what has to be exact.** Which cases a ticket needs is judgement. Getting them into the TMS has one right answer, so `npm run design:publish` does it (`scripts/lib/publish.ts`), and the publishing skill only runs it and shows what it says. The same goes for what a reviewer can't be relied on to see: the plan lists the steps an update or a retirement takes out of the TMS, because no model run kept all of them and the reviews rarely noticed.
  - The script is an MCP client of the `tms` and `jira` servers in `.mcp.json`, so it uses the same tools Copilot does and follows the workspace when it is switched to the real services. A remote server with its own sign-in, such as Atlassian's, is out of a script's reach; it then says what it could not check.
  - It plans before it writes, and the plan is what a person confirms. Run twice, it creates nothing twice: a case it created is found again by the `Source:` line in its description.
  - It stops instead of guessing: when the file isn't approved, when the ticket changed after the version the design recorded (`ticket_updated`), and when a TMS case it would overwrite changed since the file last saw it (`tms_updated_at`).
  - The field mapping lives in one file, `scripts/lib/tms-mapping.ts`. Before, the model mapped the fields by hand from a table in the skill.
- **The approval is a stamp, not two fields.** `npm run design:approve -- <KEY>` writes `status: reviewed`, the name and an `approval` with the time and a hash of the file's content (`scripts/lib/approval.ts`). The validator rejects a reviewed or published file whose content doesn't match its stamp. So typing `status: reviewed` approves nothing, and a change after the approval takes it away. Three things keep Copilot from running the command: the instructions say it, a hook denies the command line, and the command refuses inside a pipeline step.
  - The limit: the hash has no key. It shows that the content is what was approved, not who approved it, and anyone who can run code in the repository could compute one. The hook stops the direct route, the one a model takes when it tries to be helpful. Where it has to hold against intent, review `test-design/` in pull requests.
- **A write to a shared system always passes a person.**
  - A `preToolUse` hook asks before every tool of the `jira` and `tms` servers that isn't on the read-only list in `config/shared-systems.json`. It runs before every tool call, in a plain chat too, and it doesn't depend on any agent's tool list. A tool the list doesn't know asks as well, so a real server with more tools than the mock can't write through one nobody thought of. A test checks the list against what the mock servers declare as read-only.
  - A second hook reads shell commands: it asks before `npm run design:publish … --write`, and it denies the commands that are a person's to run (`design:approve`, `flow`, `demo:reset`, `mcp`, `global:install`).
  - The hooks have no switch of their own that turns the question off, and in a headless run a question counts as a no. They are part of the folder's configuration, though, and the Copilot CLI loads that only for a folder it trusts. A session that starts with "Skipped repository hooks" has no guard at all: in one such session, with every tool allowed, a publish wrote to the mock TMS and nobody was asked. So "no model session writes to Jira or the TMS unattended" is true of a trusted folder. `npm run design:approve` also refuses by itself inside a CLI session; the publisher can't, because a write a person allowed looks the same to it.
  - Two limits. Per the hooks reference, a hook that times out doesn't deny: the call falls back to the session's own approvals. And the commands hook reads the command line, not what the command does: a script that Copilot writes and then runs gets past it.
- **An assumption can't reach the TMS as a fact.** A ticket rarely gives everything a case needs: a shipping fee, what Cancel does. The analysis lists such assumptions with their open questions; each case that rests on one names it in `assumptions`; the validator warns when the analysis has an assumption that no case names; the review treats an unnamed one as blocking; and the publisher writes each as a line "Assumed, not in <KEY>: …" into the TMS case, with a tag, until the question is answered and the case is updated.
- **Quality checks as code, not just prose.** A JSON Schema and a validator check structure and traceability: every acceptance criterion is covered, case ids are unique, a reviewed file carries a valid approval. The `postToolUse` hook feeds their errors back to the agent automatically. `npm run check` runs on every push (`.github/workflows/check.yml`).
- **Requirements only from the ticket.** Another `preToolUse` hook denies any tool call that reaches the demo's own files: the docs, the raw ticket files, the mocks and their tests. Copilot can only learn a ticket through the Jira tools, as it would on a real team, so what it finds is its own. A team adopting this can drop that hook once the mocks are gone.

## Official references

- Custom instructions (CLI): https://docs.github.com/en/copilot/how-tos/copilot-cli/customize-copilot/add-custom-instructions
- Instruction support by surface: https://docs.github.com/en/copilot/reference/custom-instructions-support
- Customization cheat sheet: https://docs.github.com/en/copilot/reference/customization-cheat-sheet
- Custom agents: https://docs.github.com/en/copilot/reference/custom-agents-configuration and https://code.visualstudio.com/docs/agents/reference/custom-agent-file-reference
- Agent skills: https://docs.github.com/en/copilot/how-tos/copilot-cli/customize-copilot/add-skills and https://code.visualstudio.com/docs/agents/reference/agent-skills-reference
- Hooks: https://docs.github.com/en/copilot/reference/hooks-reference
- MCP in the CLI: https://docs.github.com/en/copilot/how-tos/copilot-cli/customize-copilot/add-mcp-servers
- MCP in VS Code: https://code.visualstudio.com/docs/agents/reference/mcp-configuration
- VS Code agent harnesses: https://code.visualstudio.com/docs/agents/run/agent-harnesses
- VS Code subagents: https://code.visualstudio.com/docs/agents/run/subagents
- VS Code, migrating from the Local harness: https://code.visualstudio.com/docs/agent-customization/migrate-customizations
- CLI programmatic use: https://docs.github.com/en/copilot/reference/copilot-cli-reference/cli-programmatic-reference
- JetBrains, custom agents: https://docs.github.com/en/copilot/how-tos/copilot-in-your-ide/use-copilot-agents/use-custom-agents?tool=jetbrains
- JetBrains, MCP: https://docs.github.com/en/copilot/how-tos/copilot-in-your-ide/customize-copilot/extend-copilot-with-tools-and-context/extend-copilot-chat-with-mcp?tool=jetbrains
- JetBrains plugin and its supported IDE versions: https://plugins.jetbrains.com/plugin/17718-github-copilot
- Copilot plans (what Free includes): https://docs.github.com/en/copilot/get-started/plans
- Feature matrix by surface: https://docs.github.com/en/copilot/reference/copilot-feature-matrix
