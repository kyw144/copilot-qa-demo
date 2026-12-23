# Glossary

The words this repository uses, in plain terms.

| Word | What it means here |
|---|---|
| **Copilot Chat** | The chat panel where you ask GitHub Copilot for work, in VS Code, a JetBrains IDE, or a terminal (the *Copilot CLI*). |
| **Skill** | A piece of work Copilot knows how to do from start to finish, written down as instructions in `.github/skills/<name>/SKILL.md`. Copilot picks the right one from what you ask; you can also call one by name, such as `/cover-story`. This repository has seven. |
| **Instructions** | Team rules Copilot always follows in this repository (`.github/copilot-instructions.md`), or only when it works on certain files (`.github/instructions/`), such as the format of a test-case file. |
| **Agent** (custom agent) | A ready-made chat setup you pick in the agent picker, with its own instructions and a fixed set of tools. Here there is one, the *Test Case Reviewer*, whose tools can only read. |
| **MCP server** | A connection that gives Copilot tools for another system: reading a Jira ticket, listing TMS cases, clicking in a browser. MCP is the Model Context Protocol, a common standard for such connections. |
| **Mock** | A local stand-in for a service. The repository tests use Jira and TMS fixtures; the live demo uses Jira Cloud and Qase. |
| **Hook** | A small script Copilot runs before or after each of its actions. Hooks here ask you before any write to Jira or the TMS, check every test-case file after an edit, and stop Copilot from running the commands that are yours. A hook holds even when the model forgets an instruction. |
| **TMS** | Test management system: where a team keeps its test cases and runs (Qase, qTest, Zephyr, TestRail, Xray). The demo uses Qase. |
| **Test design** | The two files Copilot writes for a ticket in `test-design/<KEY>/`: `analysis.md` (what the ticket asks, what's unclear, which techniques fit) and `test-cases.yaml` (the cases). |
| **User's path** | How cases are written here: each case starts the way a user gets to the feature, then checks each value that matters as a step along the way. |
| **Assumption** | Something a case has to take for granted because the ticket doesn't say it, such as a shipping fee. It is named on the case and goes into the TMS marked as an assumption until the product owner answers. |
| **Open question** | Something only the product owner can answer. Copilot lists them instead of making answers up. |
| **Approval** | Your sign-off on a ticket's cases: `npm run design:approve -- <KEY>`, run by you in a terminal. It covers exactly the content you read; a later change needs a new approval. |
| **Publishing** | Putting approved cases into the TMS. A script does it the same way every time, after you click Allow. |
| **Traceability** | The links between tickets and cases: each published case names its source ticket and case id, and the ticket gets a comment with the case ids. Updating coverage after a change follows these links. |
| **Headless** | Copilot running from a script with no chat window, as `npm run flow` does. |
| **Playwright** | A tool that drives a real browser, used here for UI tests and, through its MCP server, for letting Copilot look at the app. |
