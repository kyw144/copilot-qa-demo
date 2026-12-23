# Jira Cloud and Qase setup

The workspace already configures Atlassian Rovo MCP v2 as `jira` and Qase MCP as `tms`. The skills, hooks and scripts use those names. Run `npm run mcp` to check the entries. To restore them from the presets, run:

```powershell
npm run mcp -- jira=atlassian tms=qase
```

Start a new Copilot session after changing the entries so it reloads the servers.

**The write guard stays on.** In a trusted workspace, a hook asks before every tool of the `jira` and `tms` servers that isn't on the read-only list in `config/shared-systems.json`.

**The publisher uses the same Qase server.** Run the plan without `--write` and read it first. The publisher uses the token from its terminal and compares the cases already in Qase with the approved design. The script cannot reuse the editor's Jira OAuth session; the publishing skill uses the signed-in Jira tools to verify ticket freshness before it runs the write.

The TMS project code the publisher uses is `tms.project` in `config/shared-systems.json` (`SHOPQA`), or `--project <CODE>` on the command line.

## Qase (free plan)

The demo uses the official Qase MCP server. The free plan includes the REST API:
- up to 4 users and 2 projects;
- unlimited test cases;
- 30 days of run history.

The official MCP server runs locally with an API token and works on the free plan. Qase's hosted MCP server is for paid plans only.

1. Sign up at https://qase.io. A new workspace starts with a 14-day trial of paid features and then drops to Free; nothing in this demo depends on the trial.
2. Create a project with the code **SHOPQA**. If you use another code, set it as `tms.project` in `config/shared-systems.json`.
3. Create an API token at https://app.qase.io/user/api/token.
4. Put the token in the environment that starts VS Code or the CLI, never in a file in the repository. As a permanent user variable in PowerShell:

   ```powershell
   [Environment]::SetEnvironmentVariable("QASE_API_TOKEN", "<your token>", "User")
   ```

   Then restart VS Code or the terminal. `.mcp.json` passes it on as `${QASE_API_TOKEN}`.
5. In a Copilot session, verify access with `qase_list` for cases in `SHOPQA`.

Service notes:
- **No Jira link inside Qase.** `qase_external_issue_link` needs Qase's Jira integration, which the free plan doesn't include. The publisher links the other way, with a Jira comment, and puts the ticket key in each case's tags.
- **QQL search (`qql_search`) is a paid feature.** The skills and the publisher use `qase_list` instead.
- **EU cluster:** if your workspace is on `app-eu.qase.io`, also set `QASE_API_DOMAIN`. See the server's docs: https://github.com/qase-tms/qase-mcp-server/blob/main/docs/self-run.md

## Jira Cloud (free plan) with Atlassian's Rovo MCP server

Jira Cloud Free still exists (up to 10 users). Atlassian's official MCP server is remote: streamable HTTP at `https://mcp.atlassian.com/v2/mcp`, with OAuth 2.1 sign-in in the browser. Atlassian's documentation only asks for an Atlassian Cloud site. The one community report about Free sites describes v2 failing there at first, until Atlassian fixed a bug in its permission check.

1. Use a Jira Cloud site with a **SCRUM** project that holds the demo tickets (their texts are in `mock-data/jira/`), and give whoever runs the demo access to it.
2. When Copilot opens the Atlassian OAuth page, sign in and allow access to that site. If your organisation restricts MCP access, an Atlassian admin has to allow it first.
3. Use `getAccessibleAtlassianResources` to confirm the site, then ask Copilot to read `SCRUM-12` and its comments. This story has an acceptance criterion in a comment.

The skills use only primary tools of the v2 server:
- `getAccessibleAtlassianResources`, for the required `cloudId`;
- `getJiraIssue`;
- `listJiraIssueComments`;
- `searchJiraIssuesUsingJql`;
- `addOrEditJiraIssueComment`.

Atlassian retires the old v1 names (for example `addCommentToJiraIssue`) on 2027-03-01, so the v2 names are the safe choice.

API-token authentication instead of OAuth is possible, but an organisation admin has to enable it first. See https://developer.atlassian.com/cloud/rovo-mcp/guides/configuring-authentication-via-api-token/

## Keeping secrets out of the repository

- `.mcp.json` refers to secrets through environment variables only, as in `${QASE_API_TOKEN}`.
- `.env` and `*.local.json` are git-ignored, in case you keep a local helper file.
- Neither the Atlassian OAuth tokens nor the Qase token are ever written to this folder.
