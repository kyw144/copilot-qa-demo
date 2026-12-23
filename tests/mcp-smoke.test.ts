// End-to-end check of the MCP servers over stdio, started the way an MCP client starts them:
// `node <absolute path>/main.ts` from an unrelated working directory.
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { REPO_ROOT } from '../mcp-servers/shared/state.ts';

let stateDir: string;

beforeAll(() => {
  stateDir = mkdtempSync(join(tmpdir(), 'mcp-smoke-'));
});
afterAll(() => rmSync(stateDir, { recursive: true, force: true }));

async function connect(entry: string): Promise<Client> {
  const transport = new StdioClientTransport({
    command: process.execPath,
    args: [join(REPO_ROOT, entry)],
    cwd: tmpdir(),
    env: { ...(process.env as Record<string, string>), DEMO_STATE_DIR: stateDir },
    stderr: 'pipe',
  });
  const client = new Client({ name: 'smoke-test', version: '0.0.0' });
  await client.connect(transport);
  return client;
}

const text = (result: unknown): string =>
  ((result as { content: Array<{ type: string; text?: string }> }).content[0]?.text ?? '');

describe('jira-mock over stdio', () => {
  it('lists the Atlassian v2 tool names and serves an issue with its comments', async () => {
    const client = await connect('mcp-servers/jira-mock/src/main.ts');
    try {
      const { tools } = await client.listTools();
      expect(tools.map((t) => t.name).sort()).toEqual([
        'addOrEditJiraIssueComment', 'atlassianUserInfo', 'getAccessibleAtlassianResources', 'getJiraIssue',
        'listJiraIssueComments', 'listJiraIssueTransitions', 'listJiraProjects', 'searchJiraIssuesUsingJql', 'transitionJiraIssue',
      ]);
      expect(client.getInstructions()).toContain('listJiraIssueComments');

      const issue = JSON.parse(text(await client.callTool({ name: 'getJiraIssue', arguments: { issueIdOrKey: 'SCRUM-12' } })));
      expect(issue.fields.summary).toBe('Apply a discount code at checkout');
      const comments = JSON.parse(text(await client.callTool({ name: 'listJiraIssueComments', arguments: { issueIdOrKey: 'SCRUM-12' } })));
      expect(comments.total).toBe(3);

      const search = JSON.parse(text(await client.callTool({ name: 'searchJiraIssuesUsingJql', arguments: { jql: 'project = SCRUM', maxResults: 4 } })));
      expect(search.nextPageToken).toBe('4');

      const moved = JSON.parse(text(await client.callTool({ name: 'transitionJiraIssue', arguments: { issueIdOrKey: 'SCRUM-13', transitionName: 'Start testing' } })));
      expect(moved.to).toBe('In Testing');

      const bad = await client.callTool({ name: 'searchJiraIssuesUsingJql', arguments: { jql: 'status = ' } });
      expect(bad.isError).toBe(true);
      expect(text(bad)).toMatch(/^JQL error/);

      const missing = await client.callTool({ name: 'getJiraIssue', arguments: { issueIdOrKey: 'SHOP-404' } });
      expect(missing.isError).toBe(true);

      const resource = await client.readResource({ uri: 'jira://issue/SCRUM-15' });
      expect((resource.contents[0] as { text: string }).text).toContain('# SCRUM-15');
    } finally {
      await client.close();
    }
  });
});
describe('tms-mock over stdio', () => {
  it('speaks the Qase tool names: context, suite, bulk create, update', async () => {
    const client = await connect('mcp-servers/tms-mock/src/main.ts');
    try {
      const { tools } = await client.listTools();
      expect(tools.map((t) => t.name).sort()).toEqual([
        'qase_case_bulk_create', 'qase_case_create', 'qase_case_update', 'qase_get',
        'qase_list', 'qase_project_context', 'qase_run_create', 'qase_suite_create',
      ]);

      const ctx = JSON.parse(text(await client.callTool({ name: 'qase_project_context', arguments: { code: 'SHOPQA' } })));
      expect(ctx.suites.entities.find((s: { path: string }) => s.path === 'Checkout').id).toBe(1);

      const suite = JSON.parse(text(await client.callTool({
        name: 'qase_suite_create',
        arguments: { code: 'SHOPQA', title: 'Discount codes', parent_id: 1 },
      })));
      expect(suite).toEqual({ id: 5, path: 'Checkout/Discount codes' });

      const created = JSON.parse(text(await client.callTool({
        name: 'qase_case_bulk_create',
        arguments: {
          code: 'SHOPQA',
          cases: [{
            title: 'Percentage code reduces the subtotal',
            suite_id: suite.id,
            priority: 'high',
            automation: 1,
            tags: ['SCRUM-12'],
            steps: [{ action: 'Apply SAVE10 to a €40.00 cart', expected_result: 'Discount line shows −€4.00' }],
          }],
        },
      })));
      expect(created).toEqual({ ids: [7] });

      const updated = await client.callTool({ name: 'qase_case_update', arguments: { code: 'SHOPQA', id: 7, status: 'draft' } });
      expect(updated.isError).toBeFalsy();

      const invalid = await client.callTool({ name: 'qase_case_bulk_create', arguments: { code: 'SHOPQA', cases: [{ title: 'x', priority: 'urgent' }] } });
      expect(invalid.isError).toBe(true);
      expect(text(invalid)).toContain("'urgent' is not a valid priority");
    } finally {
      await client.close();
    }
  });
});
