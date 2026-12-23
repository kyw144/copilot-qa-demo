# Copilot for QA: from a Jira ticket to test cases in your test management system

You give GitHub Copilot a Jira key. It reads the ticket and its comments, checks which test cases you already have, and writes test cases a tester can follow step by step. You review them with it in plain words, a person approves them, and then a script publishes them to the test management system (TMS) and links them back to the ticket. Any published case in the TMS, yours or one a colleague wrote by hand, can then become a Playwright UI test or a Java API test.

What a QA gets out of it:

- **Less typing, the same judgement.** Copilot drafts the analysis and the cases. You decide what is right, in the same chat: "make this case high priority", "add a step for an empty field".
- **Requirements only from the ticket.** Anything the ticket doesn't say becomes an open question, and every case that had to guess says so in its *assumptions*. A guess never reaches the TMS looking like a requirement.
- **Classic test design, done every time.** Equivalence partitions, boundary values, decision tables, state transitions and pairwise, chosen per rule of the ticket.
- **Nothing written behind your back.** Copilot asks before every write to Jira or the TMS. It can't approve its own work, and the publishing refuses a file nobody approved.

The demo uses Jira Cloud (`SCRUM`) and Qase (`SHOPQA`). Copilot signs into Jira in the browser and Qase reads `QASE_API_TOKEN` from the launch environment. See [service setup](docs/real-tools.md). The repository's automated checks use local fixtures, not those accounts.

> **This is the final version.** The repository is complete as an educational example of the Copilot harness and isn't developed further. Take it apart, copy what's useful into your own project, and point it at your own systems.

New to the words *skill*, *MCP server*, *hook* or *TMS*? See the [glossary](docs/glossary.md).

```mermaid
flowchart LR
  J[("Jira")] --> C["1 · Copilot covers the story<br/>analysis + test cases,<br/>reviewed with you in the chat"]
  C --> R["2 · Second opinion<br/>a new chat reviews the cases<br/>(optional, read-only)"]
  R --> A{{"3 · You approve<br/>one command in your terminal"}}
  C --> A
  A --> P["4 · Copilot publishes<br/>after you click Allow"]
  P --> T[("Test management<br/>system")]
  P -- "comment with the case ids" --> J
  O["Cases colleagues<br/>wrote by hand"] -.-> T
  T -. "any published case,<br/>optional" .-> U["5 · Copilot automates<br/>Playwright UI or Java API tests"]
```

## What you can ask for

Each line is a *skill*: a piece of work Copilot knows how to do from start to finish in one chat. You don't pick it; Copilot loads it from what you ask. You can also start one by name, for example `/cover-story`.

| You want to… | Ask Copilot… | You get… |
|---|---|---|
| start the day without opening Jira | *What's on me?* | Your open Jira tickets, each with how far its test design got and the next QA step: cover it, update the coverage, publish, automate, or nothing for QA yet. Pick one, and Copilot starts that step in the same chat. |
| test a new story or bug | *Cover SCRUM-12 with test cases.* | An analysis of the ticket (is it testable, what's unclear, which cases already exist) and the test cases, shown as a table in the chat. You change them in the same chat until they're right. |
| update existing cases after a change | *Update the test coverage for SCRUM-17.* | Which existing TMS cases the change touches, and for each one: update, retire, keep, or a new case. You see every check that would leave the TMS, and why the ticket allows it. |
| get a second opinion on the cases | In a new chat: *Review test-design/SCRUM-12/test-cases.yaml against SCRUM-12.* | A list of findings (blocking, should fix, nit) with a suggested fix for each. It changes nothing. |
| put approved cases into the TMS | *Publish SCRUM-12.* | First a plan of what will be created, updated or retired. After you click Allow: the cases in the TMS, their ids in the file, and a comment on the Jira ticket. |
| automate cases from the TMS as UI tests | *Automate the SCRUM-7 test cases as Playwright tests.* or *Automate SHOPQA-3.* or *Automate the UI cases waiting for automation.* | For published cases, whoever wrote them: Playwright tests in `automation/ui-ts/specs/`, one per case and tagged with its TMS id, a test run, and a table of what passed. A failure the product causes is reported as a possible bug, never "fixed" in the test. |
| automate cases from the TMS as API tests | *Automate the SCRUM-7 test cases as Java API tests.* or *Automate the API cases waiting for automation.* | JUnit and REST Assured tests in `automation/api-java/`, a run with Maven, and the same kind of report. |

Both automation skills start from cases in the TMS, so publish a design before automating it. Automation needs a feature the practice app [Toolshop](https://practicesoftwaretesting.com) really has; the discount codes in SCRUM-12 are a Jira design exercise, not a feature of Toolshop.

## For manual QAs

You need someone to have set the repository up once (see the next section), and Copilot open in VS Code, in a JetBrains IDE or in a terminal. No code, no YAML editing.

**1. Ask.** In Copilot Chat: *Cover SCRUM-12 with test cases.* Copilot reads the ticket through the Jira connection, including the comments (acceptance criteria agreed in a comment count), the linked tickets and the epic, and looks up which cases the TMS already has.

**2. Read what comes back.** Two files appear in `test-design/SCRUM-12/`, and the chat shows:

- **A review table**, one row per case: id, title, priority, which acceptance criterion it covers, how many steps, and what it checks. It is printed from the file, so it can't leave a case out.
- **The assumptions** below the table: what the cases take for granted because the ticket doesn't say (a shipping fee, what a Cancel button does). Read this list first.
- **The verdict**: *Ready*, *Ready with questions*, or *Not ready*. A ticket that isn't testable gets questions and suggested acceptance criteria instead of invented cases.
- **Open questions** for the product owner, numbered.

Each case follows a user's path: it starts the way a user gets to the feature, then checks every value that matters as a step along the way, with the exact messages and amounts from the ticket. Want it in Excel? Ask for a spreadsheet, or run `npm run design:csv -- SCRUM-12`.

**3. Correct it in plain words**, in the same chat: *Make TC-03 high priority.* · *Merge TC-05 into TC-04.* · *The PO answered question 2: the fee is €4.99.* Copilot edits the file, checks it, and shows the table again. Repeat until it's right.

**4. Optional: a second opinion.** Open a new chat and ask: *Review test-design/SCRUM-12/test-cases.yaml against SCRUM-12.* A fresh chat judges the cases, not the reasoning that produced them. For a review that can't edit anything even by mistake, pick the **Test Case Reviewer** agent in the chat's agent picker first.

**5. Approve.** When the cases are right, run this yourself in a terminal (in VS Code: the Terminal panel next to the chat):

```powershell
npm run design:approve -- SCRUM-12
```

Your approval covers exactly what you read: if anyone changes the file afterwards, it needs approving again. Copilot can't run this command for you, and it can't approve by typing into the file.

Before you approve, check three things yourself, because a model can get them wrong and a review doesn't always catch it:

- **Every amount.** Recompute totals, discounts and roundings. Reviews by a model have passed totals that were a cent off.
- **The assumptions.** Each one goes into the TMS marked as an assumption. Is that guess acceptable until the PO answers?
- **For an update: the checks that leave the TMS.** Copilot lists them, and the publish plan lists them again. A check the ticket didn't remove must not leave.

**6. Publish.** Ask: *Publish SCRUM-12.* Copilot shows the plan first. When it starts writing, VS Code asks you to confirm: read the plan, then click **Allow**. It asks once more before it posts the comment on the Jira ticket.

What Copilot won't do here: write to Jira or the TMS without your click, approve its own work, publish a file nobody approved, overwrite a case a tester changed in the TMS since, or quietly fill a gap in the ticket. When it's stuck, it stops and tells you what it needs.

## For automation QAs

### Setup

You need Node.js 22.18 or later and GitHub Copilot (any plan, Copilot Free included) in VS Code, the Copilot CLI or a JetBrains IDE with the Copilot CLI agent.

```powershell
npm install
```

```powershell
npm run check
```

`npm run check` runs the type check, the automated tests and the test-case validator. `npm run doctor` checks the rest of the machine (Copilot CLI, a browser, JDK, Maven, the saved login) and prints the command that fixes each gap.

- **VS Code:** open the repository root itself as the workspace, trust the folder, and use Chat with **Copilot** as the session target. Follow [service setup](docs/real-tools.md) to sign into Jira and set the Qase token first.
- **Copilot CLI:** run `copilot` in the repository root and **trust the folder**. The CLI loads the repository's hooks and MCP servers only in a trusted folder; a session that starts with "Skipped repository hooks" is not guarded.
- **Automation projects:** `automation/ui-ts` needs `npm install` and a browser (`npx playwright install chromium`, or set `PLAYWRIGHT_CHANNEL` to `msedge`). `automation/api-java` needs JDK 21 or later and Maven 3.9. From the repository root: `npm run test:ui` and `npm run test:api`. See [automation/README.md](automation/README.md).
- **Signed-in pages:** set `TOOLSHOP_EMAIL` and `TOOLSHOP_PASSWORD`, then run `npm run auth` in `automation/ui-ts`. It saves a login to a git-ignored file that the `playwright-auth` server and the tests start from.

### How the parts fit

The judgement is the model's: what to test, which technique fits, what a case should check. Whatever has one right answer is code: the file format, the approval, publishing, and the questions before every write.

| Part | Where | What it does here |
|---|---|---|
| Repository instructions | [.github/copilot-instructions.md](.github/copilot-instructions.md) | Always on: which systems exist, which skill does what, never write to Jira or the TMS unasked. |
| Path-specific instructions | [.github/instructions/](.github/instructions/) | Load only for matching files: the format of `test-cases.yaml` and `analysis.md`, coding rules for the Java and Playwright tests, and no new or upgraded dependencies in `pom.xml` or `package.json` without a person. |
| Skills | [.github/skills/](.github/skills/) | The seven pieces of work in the table above. Each is a `SKILL.md` plus reference files it reads when needed (`cover-story/references/` holds the analysis method and one file per design technique). |
| Custom agent | [.github/agents/](.github/agents/) | One: the *Test Case Reviewer*, which runs the review skill with tools that only read and a fresh context. |
| MCP servers | [.mcp.json](.mcp.json), [mcp-servers/](mcp-servers/) | The connections to Jira, the TMS and a browser (table below). |
| Hooks | [.github/hooks/](.github/hooks/) | Small scripts Copilot runs before and after its tool calls, so the rules hold whatever the model does (table below). |
| Scripts | [scripts/](scripts/) | The exact parts: validator, approval, publisher, the headless pipeline, the demo reset, the MCP switch. |
| Personal instructions | [global/personal-instructions.md](global/personal-instructions.md) | One engineer's preferences that follow them into every repository: `npm run global:install`. |

More on each part and how VS Code, the CLI and JetBrains support it: [docs/copilot-customization.md](docs/copilot-customization.md).

### MCP servers

| Server | What it is | Default |
|---|---|---|
| `jira` | Tickets and comments | Atlassian Rovo MCP v2, browser OAuth; project `SCRUM` |
| `tms` | Test cases and suites | Qase MCP, token from the environment; project `SHOPQA` |
| `playwright` | A real browser (Playwright MCP), for walking a case through the app. | Isolated browser, no login |
| `playwright-auth` | The same, starting with the login `npm run auth` saved. Every call fails with "Error reading storage state" until that file exists. | |

The skills, hooks and scripts use the names `jira` and `tms`. Both real services are already configured; `npm run mcp` shows the selected entries. The publisher is an MCP client of the same `tms` server Copilot uses.

### What keeps it safe

| Guard | Kind | What it does |
|---|---|---|
| Write guard | hook, before every tool call | Asks a person before any Jira or TMS tool that isn't on the read-only list in [config/shared-systems.json](config/shared-systems.json), even in auto-approve mode. An unknown tool asks too. In a headless run a question counts as no. |
| Person's commands | hook, before every tool call | Denies Copilot `design:approve`, `flow`, `demo:reset`, `mcp`, `global:install` and `auth`, and asks before `design:publish --write`. |
| Validation after edits | hook, after every edit | Runs the validator on a changed `test-cases.yaml` and hands the errors straight back to Copilot. |
| Demo internals | hook, before every tool call | Keeps Copilot out of `docs/`, `tests/`, `mock-data/` and `mcp-servers/`, so it learns tickets only through the Jira tools, as on a real team. Set `QA_DEMO_ALLOW_INTERNALS=1` to ask Copilot about the demo itself. |
| Approval stamp | script | `npm run design:approve` writes a hash of the file's content. The validator rejects an approved file whose content changed, so typing `status: reviewed` approves nothing. |
| Publisher | script | Publishes only an approved file, creates nothing twice, and stops when the ticket or a TMS case changed since the design. |

The limits: the hooks run only in a folder the Copilot CLI trusts; the approval hash has no key, so it proves the content, not the person; and the commands hook reads command lines, not what a script Copilot wrote would do. Where that matters, review `test-design/` in pull requests.

### Without a chat: the pipeline

```powershell
npm run flow -- SCRUM-12
```

Runs the design and the review as separate headless Copilot CLI sessions, each with only that step's permissions (the review can neither edit nor run anything), sends blocking findings back for one fix round, writes `test-design/SCRUM-12/review.md`, and stops for a person. `--dry-run` prints each step's command and permissions. Approving and publishing stay separate commands with no model involved.

### Commands

| Command | What it does |
|---|---|
| `npm run check` | Type check, tests and validator |
| `npm run design:approve -- <KEY> [--by "Name"]` | A person's approval: `status: reviewed`, the name, and a stamp over the content. Denied to Copilot |
| `npm run design:publish -- <KEY> [--write]` | Prints the publishing plan, including every step an update or retirement takes out of the TMS; `--write` publishes and writes the ids back |
| `npm run design:review -- <KEY>` | Prints the review table of a ticket's cases |
| `npm run design:csv -- <KEY> [--semicolon]` | Writes `test-cases.csv` for reviewing in a spreadsheet |
| `npm run design:init -- <KEY>` | Creates `test-design/<KEY>/` (Copilot runs it) |
| `npm run validate [-- <file>]` | Checks test-case files against the schema and the traceability rules |
| `npm run flow -- <KEY> [--from review] [--dry-run] [--model <id>]` | The headless pipeline above |
| `npm run mcp [-- tms=qase jira=atlassian]` | Shows the current MCP entries or restores the named real-service presets |
| `npm run global:install [-- --apply]` | Installs the personal instructions (dry run without `--apply`) |

### Where things live

```text
.github/
  copilot-instructions.md        repository instructions
  instructions/                  path-specific instructions (test files, test code, build files)
  skills/                        the seven skills (SKILL.md + references/ + assets/)
  agents/                        the read-only Test Case Reviewer
  hooks/                         hook config and scripts
  workflows/check.yml            runs npm run check on push and pull request
.mcp.json                        MCP servers for VS Code and the Copilot CLI
config/                          real-service variants of the servers; the read-only tool lists
mcp-servers/                     the Jira and TMS mocks
mock-data/                       demo tickets and the TMS's starting content
schemas/test-cases.schema.json   the format of a test-case file
scripts/                         validator, approval, publisher, pipeline, reset, MCP switch
test-design/                     the designs, one folder per ticket
automation/                      small Playwright (TypeScript) and Java API test projects
global/                          personal instructions template
tests/                           the repository's own tests
docs/                            feature reference, glossary, guides, a recorded run
```

### Taking it to your team

- **Real Jira and Qase:** [docs/real-tools.md](docs/real-tools.md). Both have free plans.
- **qTest, Zephyr, TestRail or Xray:** [docs/other-tms.md](docs/other-tms.md) lists every place Qase is written into the repository and what you'd change.
- **Your own model,** for long or repeated runs without Copilot credits: [docs/local-model.md](docs/local-model.md).
- **Your own rules:** copy the instruction files, change their `applyTo` patterns to your folders, and write the rules in your team's words.

## Demo tickets

Use the tickets on the Jira Cloud `SCRUM` board. [mock-data/jira/](mock-data/jira/) holds the offline test fixtures, not the source of requirements for a live session.

| Ticket | Kind |
|---|---|
| SCRUM-12 Apply a discount code at checkout | Story. The main demo |
| SCRUM-13 Reset a forgotten password | Story |
| SCRUM-14 Cart total not recalculated | Bug |
| SCRUM-15 Make product search faster and smarter | Story |
| SCRUM-16 Delivery and payment options | Story |
| SCRUM-17 Keep a discount code below its minimum | Story. A follow-up to SCRUM-12: update its coverage once SCRUM-12's cases are published |
| SCRUM-7 Sorting by name puts lowercase names last | Bug, in a feature the practice app really has: for trying the automation skills |
| SCRUM-11 | The epic above SCRUM-12, SCRUM-16 and SCRUM-17 |
| SCRUM-4 … SCRUM-10 | The rest of the backlog, in other statuses |

The cases in `SHOPQA` are whatever is currently in Qase. Copilot gets requirements only through Jira.

## What the automated checks cover

`npm run check` covers the offline Jira and TMS fixtures, the hooks, the validator, the approval, the publisher and the pipeline's permissions. It writes to neither Jira Cloud nor Qase.

To see the flow itself, read the [recorded run](docs/e2e-run-2026-12-08/README.md): one ticket from Jira to published cases in Qase, with every prompt and transcript.

## Good to know

- **Designs vary.** The same prompt gives a different design from run to run, and thinner ones on smaller models. That is why a person approves, and why the amounts, the assumptions and the checks leaving the TMS are theirs to check.
- **Publishing to Qase.** The recorded run created its cases in a real Qase project. Updating and retiring cases is covered by tests against the offline fixture, so read the plan closely the first time you do it on real cases.
- **API tests.** The Java test in the repository is a hand-written example, and none was written by the `automate-api-tests` skill. Read what the skill writes before you rely on it.
- **JetBrains.** The setup follows the documentation and hasn't been run there. VS Code and the Copilot CLI are the surer choice.
- **The demo-internals hook checks paths, not what a command does.** A shell command that searches recursively without naming a folder can still reach the blocked folders.
