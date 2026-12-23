// Mock Jira MCP server (stdio).
// Tool names mirror the primary Jira tools of Atlassian's Rovo MCP server v2
// (https://developer.atlassian.com/cloud/rovo-mcp/guides/supported-tools/), so the agents and
// skills in this repository work unchanged when the real server is configured under the same
// name ("jira") in .mcp.json. Data: mock-data/jira/*.md (+ .demo-state/).

import { join } from 'node:path';
import { McpServer, ResourceTemplate } from '@modelcontextprotocol/sdk/server/mcp.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { z } from 'zod';
import { REPO_ROOT, errorResult, jsonResult, log, stateDir } from '../../shared/state.ts';
import { JiraStore } from './store.ts';
import { JqlError } from './jql.ts';

const NAME = 'jira-mock';

export function createJiraServer(store: JiraStore): McpServer {
  const server = new McpServer(
    { name: NAME, version: '0.1.0', title: 'Jira (mock, Acme Shop demo)' },
    {
      instructions: [
        'Mock Jira for the fictional Acme Shop (project key SCRUM). Issues SCRUM-4 … SCRUM-17 are demo data.',
        'Tools mirror the Atlassian Rovo MCP server v2. cloudId is optional here; the real server requires it',
        '(get it from getAccessibleAtlassianResources). getJiraIssue does not return comment bodies:',
        'call listJiraIssueComments — product owners amend acceptance criteria in comments.',
        'JQL supports AND/OR without grouping parentheses, =, !=, ~, !~, IN, NOT IN, IS EMPTY, date comparisons,',
        'ORDER BY, currentUser() and openSprints(). Descriptions and comments are Markdown.',
      ].join(' '),
    },
  );

  const cloudId = z.string().optional().describe('Atlassian cloud id. Optional for the mock; required by the real server.');
  const issueIdOrKey = z.string().describe('Issue key such as SCRUM-12, or the numeric issue id.');

  // Every tool reports failures as tool errors (isError) instead of protocol errors, so the agent can react.
  const safely = <A>(fn: (args: A) => unknown) => async (args: A) => {
    try {
      return jsonResult(fn(args));
    } catch (e) {
      const message = e instanceof JqlError ? `JQL error: ${e.message}` : (e as Error).message;
      return errorResult(message);
    }
  };

  server.registerTool(
    'getAccessibleAtlassianResources',
    {
      title: 'List accessible Atlassian sites',
      description: 'Returns the Atlassian cloud sites (and their cloudId) the current user can access.',
      annotations: { readOnlyHint: true, openWorldHint: false },
    },
    async () => jsonResult([
      { id: store.cloudId, url: store.baseUrl, name: 'acme-shop (mock)', scopes: ['read:jira-work', 'write:jira-work'] },
    ]),
  );

  server.registerTool(
    'atlassianUserInfo',
    {
      title: 'Current user',
      description: 'Returns the user the agent is acting for.',
      annotations: { readOnlyHint: true, openWorldHint: false },
    },
    async () => jsonResult({ account_id: 'mock-account-0001', name: store.currentUser, email: store.currentUserEmail }),
  );

  server.registerTool(
    'listJiraProjects',
    {
      title: 'List Jira projects',
      description: 'Lists the Jira projects (spaces) the user can see, optionally filtered by a query.',
      inputSchema: {
        cloudId,
        query: z.string().optional().describe('Filter by project key or name.'),
      },
      annotations: { readOnlyHint: true, openWorldHint: false },
    },
    safely(({ query }: { query?: string }) => {
      const q = query?.toLowerCase();
      const values = store.listProjects().filter((p) => !q || p.key.toLowerCase().includes(q) || p.name.toLowerCase().includes(q));
      return { values, total: values.length };
    }),
  );

  server.registerTool(
    'getJiraIssue',
    {
      title: 'Get Jira issue',
      description: 'Returns one work item: description (Markdown), status, links, parent, attachments and custom fields. Comment bodies are not included — use listJiraIssueComments.',
      inputSchema: {
        cloudId,
        issueIdOrKey,
        fields: z.array(z.string()).optional().describe('Field names to return; omit or use ["*all"] for everything.'),
        responseContentFormat: z.enum(['markdown', 'html']).optional().describe('Only markdown is produced by the mock.'),
      },
      annotations: { readOnlyHint: true, openWorldHint: false },
    },
    safely(({ issueIdOrKey, fields }: { issueIdOrKey: string; fields?: string[] }) => store.getIssue(issueIdOrKey, fields)),
  );

  server.registerTool(
    'listJiraIssueComments',
    {
      title: 'List comments of an issue',
      description: 'Paginated comments of a work item, oldest first by default.',
      inputSchema: {
        cloudId,
        issueIdOrKey,
        maxResults: z.number().int().min(1).max(100).optional(),
        startAt: z.number().int().min(0).optional(),
        orderBy: z.enum(['created', '-created']).optional(),
      },
      annotations: { readOnlyHint: true, openWorldHint: false },
    },
    safely(({ issueIdOrKey, maxResults, startAt, orderBy }: { issueIdOrKey: string; maxResults?: number; startAt?: number; orderBy?: 'created' | '-created' }) =>
      store.listComments(issueIdOrKey, { maxResults, startAt, orderBy })),
  );

  server.registerTool(
    'searchJiraIssuesUsingJql',
    {
      title: 'Search issues with JQL',
      description: 'Searches issues with JQL, e.g. project = SCRUM AND status = "Ready for QA" ORDER BY priority DESC.',
      inputSchema: {
        cloudId,
        jql: z.string().describe('JQL query.'),
        fields: z.array(z.string()).optional().describe('Fields to return for each issue (default: summary, status, type, priority, assignee, labels, parent, updated).'),
        maxResults: z.number().int().min(1).max(100).optional().describe('Page size, default 50.'),
        nextPageToken: z.string().optional().describe('Token from the previous page.'),
      },
      annotations: { readOnlyHint: true, openWorldHint: false },
    },
    safely(({ jql, fields, maxResults, nextPageToken }: { jql: string; fields?: string[]; maxResults?: number; nextPageToken?: string }) => {
      const startAt = nextPageToken ? Number(nextPageToken) || 0 : 0;
      const page = store.search(jql, { fields, maxResults, startAt });
      return { ...page, nextPageToken: page.isLast ? null : String(page.startAt + page.issues.length) };
    }),
  );

  server.registerTool(
    'addOrEditJiraIssueComment',
    {
      title: 'Add or edit a comment',
      description: 'Adds a comment (Markdown) to a work item, or edits your own comment when commentId is given. Comments are written as the current user and are visible to everyone on the ticket.',
      inputSchema: {
        cloudId,
        issueIdOrKey,
        commentBody: z.string().min(1).describe('Comment text in Markdown.'),
        commentId: z.string().optional().describe('Id of your existing comment to edit.'),
        contentFormat: z.enum(['markdown', 'html']).optional(),
      },
      annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: false },
    },
    safely(({ issueIdOrKey, commentBody, commentId }: { issueIdOrKey: string; commentBody: string; commentId?: string }) =>
      store.addOrEditComment(issueIdOrKey, commentBody, commentId)),
  );

  server.registerTool(
    'listJiraIssueTransitions',
    {
      title: 'List status transitions',
      description: 'Lists the workflow transitions available for a work item in its current status.',
      inputSchema: { cloudId, issueIdOrKey },
      annotations: { readOnlyHint: true, openWorldHint: false },
    },
    safely(({ issueIdOrKey }: { issueIdOrKey: string }) => store.getTransitions(issueIdOrKey)),
  );

  server.registerTool(
    'transitionJiraIssue',
    {
      title: 'Change issue status',
      description: 'Moves a work item to another status by transitionId or transitionName (see listJiraIssueTransitions).',
      inputSchema: {
        cloudId,
        issueIdOrKey,
        transitionId: z.string().optional().describe('Transition id, e.g. "41".'),
        transitionName: z.string().optional().describe('Transition or target status name, e.g. "Start testing".'),
      },
      annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: true, openWorldHint: false },
    },
    safely(({ issueIdOrKey, transitionId, transitionName }: { issueIdOrKey: string; transitionId?: string; transitionName?: string }) => {
      const wanted = transitionId ?? transitionName;
      if (!wanted) throw new Error('Pass transitionId or transitionName.');
      return store.transitionIssue(issueIdOrKey, wanted);
    }),
  );

  // A resource per issue, so a ticket can be attached to a chat as context (Add Context > MCP Resources).
  server.registerResource(
    'jira-issue',
    new ResourceTemplate('jira://issue/{key}', {
      list: async () => ({
        resources: store.search('project = SCRUM ORDER BY key').issues.map((i) => ({
          uri: `jira://issue/${i.key}`,
          name: `${i.key} ${(i.fields as { summary?: string }).summary ?? ''}`.trim(),
          mimeType: 'text/markdown',
        })),
      }),
    }),
    { title: 'Jira issue', description: 'A mock Jira issue rendered as Markdown', mimeType: 'text/markdown' },
    async (uri, { key }) => {
      const issue = store.getIssue(String(key));
      const f = issue.fields as Record<string, any>;
      const comments = store
        .listComments(String(key), { maxResults: 100 })
        .comments.map((c) => `**${c.author.displayName}** (${c.created}):\n\n${c.body}`)
        .join('\n\n---\n\n');
      const text = [
        `# ${issue.key}: ${f.summary}`,
        `${f.issuetype?.name} · ${f.status?.name} · priority ${f.priority?.name ?? 'none'}`,
        '',
        f.description ?? '',
        '',
        '## Comments',
        '',
        comments || '_No comments._',
      ].join('\n');
      return { contents: [{ uri: uri.href, mimeType: 'text/markdown', text }] };
    },
  );

  return server;
}

/** Entry point used by main.ts: stdio transport, data from the repository. */
export async function startJiraServer(): Promise<void> {
  const store = new JiraStore({
    dataDir: process.env.JIRA_MOCK_DATA_DIR ?? join(REPO_ROOT, 'mock-data', 'jira'),
    stateFile: join(stateDir(), 'jira-state.json'),
    currentUser: process.env.JIRA_MOCK_USER,
  });
  const server = createJiraServer(store);
  await server.connect(new StdioServerTransport());
  log(NAME, `ready: ${store.search('').total} issues, state in ${stateDir()}`);
}
