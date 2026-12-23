// Consistency checks for the Copilot customisation files: they are only text, so nothing else
// would notice a skill whose name does not match its folder, or an agent that references a tool
// the MCP server does not have.
import { readdirSync, readFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { parse } from 'yaml';
import { REPO_ROOT } from '../mcp-servers/shared/state.ts';
import { createJiraServer } from '../mcp-servers/jira-mock/src/server.ts';
import { JiraStore } from '../mcp-servers/jira-mock/src/store.ts';
import { createTmsServer } from '../mcp-servers/tms-mock/src/server.ts';
import { TmsStore } from '../mcp-servers/tms-mock/src/store.ts';

const GITHUB = join(REPO_ROOT, '.github');

function frontMatter(path: string): Record<string, unknown> {
  const text = readFileSync(path, 'utf8');
  const match = /^---\r?\n([\s\S]*?)\r?\n---/.exec(text);
  if (!match) throw new Error(`${path}: no front matter`);
  return parse(match[1] ?? '') as Record<string, unknown>;
}

let dir: string;
const toolNames: Record<string, string[]> = {};
/** Per server: the tools that declare readOnlyHint. */
const readOnlyTools: Record<string, string[]> = {};

async function listTools(server: ReturnType<typeof createJiraServer>, key: string): Promise<string[]> {
  const [clientSide, serverSide] = InMemoryTransport.createLinkedPair();
  await server.connect(serverSide);
  const client = new Client({ name: 'config-test', version: '0.0.0' });
  await client.connect(clientSide);
  const { tools } = await client.listTools();
  await client.close();
  readOnlyTools[key] = tools.filter((t) => t.annotations?.readOnlyHint === true).map((t) => t.name);
  return tools.map((t) => t.name);
}

beforeAll(async () => {
  dir = mkdtempSync(join(tmpdir(), 'config-test-'));
  toolNames.jira = await listTools(createJiraServer(new JiraStore({ dataDir: join(REPO_ROOT, 'mock-data', 'jira'), stateFile: join(dir, 'j.json') })), 'jira');
  toolNames.tms = await listTools(createTmsServer(new TmsStore({ stateFile: join(dir, 't.json'), seedFile: join(REPO_ROOT, 'mock-data', 'tms', 'seed.json') })), 'tms');
});
afterAll(() => rmSync(dir, { recursive: true, force: true }));

describe('skills', () => {
  const skillsDir = join(GITHUB, 'skills');
  for (const name of readdirSync(skillsDir)) {
    it(`${name}: name matches the folder, description fits, linked files exist`, () => {
      const file = join(skillsDir, name, 'SKILL.md');
      const fm = frontMatter(file);
      expect(fm.name).toBe(name);
      expect(name).toMatch(/^[a-z0-9]+(-[a-z0-9]+)*$/);
      expect(String(fm.description).length).toBeGreaterThan(50);
      expect(String(fm.description).length).toBeLessThanOrEqual(1024);
      for (const [, target] of readFileSync(file, 'utf8').matchAll(/\]\(((?:\.\.\/[a-z-]+\/)?(?:references|assets|scripts)\/[^)]+)\)/g)) {
        expect(existsSync(join(skillsDir, name, target!.split('#', 1)[0]!)), `${name} links to ${target}`).toBe(true);
      }
      // The references link to each other and to the assets: every relative .md or .yaml link resolves.
      for (const sub of ['references', 'assets'].filter((d) => existsSync(join(skillsDir, name, d)))) {
        for (const ref of readdirSync(join(skillsDir, name, sub)).filter((f) => f.endsWith('.md'))) {
          for (const [, target] of readFileSync(join(skillsDir, name, sub, ref), 'utf8').matchAll(/\]\(([^):#]+\.(?:md|yaml))\)/g)) {
            expect(existsSync(join(skillsDir, name, sub, target!)), `${name}/${sub}/${ref} links to ${target}`).toBe(true);
          }
        }
      }
    });
  }
});

describe('custom agents', () => {
  const agentsDir = join(GITHUB, 'agents');
  for (const file of readdirSync(agentsDir).filter((f) => f.endsWith('.agent.md'))) {
    it(`${file}: has a description and only references MCP tools that exist`, () => {
      const fm = frontMatter(join(agentsDir, file));
      expect(String(fm.description ?? '').length).toBeGreaterThan(30);
      for (const tool of (fm.tools as string[] | undefined) ?? []) {
        const [server, name] = tool.split('/');
        if (name && name !== '*' && server && toolNames[server]) {
          expect(toolNames[server], `${file} references ${tool}`).toContain(name);
        }
      }
    });
  }
});

describe('the one custom agent', () => {
  // The work is in skills, and who may write to Jira or the TMS is decided by the write guard and by
  // the pipeline's stage permissions (tests/hooks.test.ts, tests/flow.test.ts). One agent remains,
  // for the two things a skill can't give: tools that only read, and a fresh context. The runtime
  // silently ignores tool names it doesn't know and grants everything for '*', so that list is only
  // as good as this test.
  const agents = readdirSync(join(GITHUB, 'agents')).filter((f) => f.endsWith('.agent.md')).map((f) => f.replace('.agent.md', ''));
  const tools = (id: string) => [...((frontMatter(join(GITHUB, 'agents', `${id}.agent.md`)).tools as string[]) ?? [])].sort();

  it('is the reviewer, and nothing else', () => {
    expect(agents).toEqual(['test-case-reviewer']);
  });

  it('can only read: files, Jira and the TMS', () => {
    const expected = [
      'read', 'search',
      'jira/getAccessibleAtlassianResources', 'jira/getJiraIssue', 'jira/listJiraIssueComments',
      'tms/qase_project_context', 'tms/qase_list', 'tms/qase_get',
    ];
    expect(tools('test-case-reviewer')).toEqual([...expected].sort());
  });

  it('gets its know-how from the review skill instead of carrying its own copy', () => {
    const body = readFileSync(join(GITHUB, 'agents', 'test-case-reviewer.agent.md'), 'utf8');
    expect(body).toContain('test-case-review');
    expect(existsSync(join(GITHUB, 'skills', 'test-case-review', 'SKILL.md'))).toBe(true);
    expect(body.length).toBeLessThan(1500);
  });
});

describe('shared systems (config of the write guard)', () => {
  // The guard asks before every Jira or TMS tool that isn't on a read-only list. That list is only
  // as good as this test: every tool of the mocks has to be classified the way the server declares it.
  const config = JSON.parse(readFileSync(join(REPO_ROOT, 'config', 'shared-systems.json'), 'utf8')) as Record<string, { readOnlyTools: string[]; bareToolPattern?: string }>;

  it('covers every MCP server of .mcp.json except the browser ones', () => {
    // The Playwright servers drive a browser on a test site; nothing the team shares is behind them.
    const mcp = JSON.parse(readFileSync(join(REPO_ROOT, '.mcp.json'), 'utf8'));
    const shared = Object.keys(mcp.mcpServers).filter((name) => !name.startsWith('playwright'));
    expect(Object.keys(config).sort()).toEqual(shared.sort());
  });

  it('the Playwright servers are pinned and keep the saved login out of git', () => {
    const mcp = JSON.parse(readFileSync(join(REPO_ROOT, '.mcp.json'), 'utf8'));
    const gitignore = readFileSync(join(REPO_ROOT, '.gitignore'), 'utf8');
    for (const name of ['playwright', 'playwright-auth']) {
      expect(mcp.mcpServers[name].args, name).toContain('@playwright/mcp@0.0.86');
    }
    const state = (mcp.mcpServers['playwright-auth'].args as string[]).find((a) => a.startsWith('--storage-state='));
    expect(state).toBe('--storage-state=automation/ui-ts/playwright/.auth/customer.json');
    expect(gitignore).toContain('automation/ui-ts/playwright/.auth/');
  });

  for (const server of ['jira', 'tms']) {
    it(`${server}: a tool is on the read-only list if and only if the server says it only reads`, () => {
      const listed = new Set(config[server]!.readOnlyTools);
      for (const name of toolNames[server]!) {
        expect(listed.has(name), `${server}/${name}`).toBe(readOnlyTools[server]!.includes(name));
      }
    });

    it(`${server}: every tool is recognised without its server prefix`, () => {
      const pattern = new RegExp(config[server]!.bareToolPattern!, 'i');
      for (const name of toolNames[server]!) expect(pattern.test(name), name).toBe(true);
    });
  }
});

describe('instructions', () => {
  it('path-specific instruction files declare applyTo', () => {
    const instructionsDir = join(GITHUB, 'instructions');
    for (const file of readdirSync(instructionsDir).filter((f) => f.endsWith('.instructions.md'))) {
      expect(frontMatter(join(instructionsDir, file)).applyTo, file).toBeTruthy();
    }
  });
});

describe('MCP configuration', () => {
  it('the demo config and catalog use only the real Jira and Qase presets', () => {
    const mcp = JSON.parse(readFileSync(join(REPO_ROOT, '.mcp.json'), 'utf8'));
    const catalog = JSON.parse(readFileSync(join(REPO_ROOT, 'config', 'mcp-servers.json'), 'utf8'));
    expect(Object.keys(catalog.jira)).toEqual(['atlassian']);
    expect(Object.keys(catalog.tms)).toEqual(['qase']);
    expect(mcp.mcpServers.jira).toEqual(catalog.jira.atlassian);
    expect(mcp.mcpServers.jira.url).toBe('https://mcp.atlassian.com/v2/mcp');
    expect(mcp.mcpServers.tms).toEqual(catalog.tms.qase);
    expect(mcp.mcpServers.tms.env.QASE_API_TOKEN).toBe('${QASE_API_TOKEN}');
  });

  it('the mock TMS exposes exactly the Qase tool names the publishing skill relies on', () => {
    const skill = readFileSync(join(GITHUB, 'skills', 'tms-publishing', 'SKILL.md'), 'utf8');
    for (const [, name] of skill.matchAll(/`(qase_[a-z_]+)`/g)) expect(toolNames.tms, name).toContain(name);
  });

  it('the skills only name Jira tools the mock (and Atlassian v2) provide', () => {
    const files = [
      join(GITHUB, 'skills', 'cover-story', 'references', 'analysis.md'),
      join(GITHUB, 'skills', 'cover-story', 'references', 'existing-coverage.md'),
      ...readdirSync(join(GITHUB, 'skills')).map((name) => join(GITHUB, 'skills', name, 'SKILL.md')),
    ];
    const skill = files.map((file) => readFileSync(file, 'utf8')).join('\n');
    for (const [, name] of skill.matchAll(/`((?:get|list|search|addOrEdit|transition)[A-Z][A-Za-z]+)`/g)) {
      expect(toolNames.jira, name).toContain(name);
    }
  });
});
