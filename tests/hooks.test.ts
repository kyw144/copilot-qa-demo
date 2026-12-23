// The hook scripts are run the way Copilot runs them: a JSON event on stdin, one JSON object on stdout.
import { spawnSync } from 'node:child_process';
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { parse as parseYaml, stringify as stringifyYaml } from 'yaml';
import { REPO_ROOT } from '../mcp-servers/shared/state.ts';

const config = JSON.parse(readFileSync(join(REPO_ROOT, '.github', 'hooks', 'qa-guardrails.json'), 'utf8'));

function runHook(script: string, stdin: string, env: Record<string, string> = {}) {
  const result = spawnSync(process.execPath, [join(REPO_ROOT, '.github', 'hooks', 'scripts', script)], {
    input: stdin,
    cwd: REPO_ROOT,
    env: { ...process.env, ...env },
    encoding: 'utf8',
  });
  return { status: result.status, stdout: result.stdout, json: JSON.parse(result.stdout || 'null') };
}

/** Hook matchers are anchored as ^(?:PATTERN)$ — see the hooks reference. */
const matches = (pattern: string, toolName: string) => new RegExp(`^(?:${pattern})$`).test(toolName);

/** The matcher of the configured hook that runs the given script. */
function matcherOf(event: 'preToolUse' | 'postToolUse', script: string): string {
  const entry = config.hooks[event].find((hook: { command: string }) => hook.command.endsWith(script));
  if (!entry) throw new Error(`No ${event} hook runs ${script}`);
  return entry.matcher;
}

describe('hook configuration', () => {
  it('runs the write guard before every tool call, so no tool name can slip past a matcher', () => {
    const pattern = matcherOf('preToolUse', 'guard-shared-writes.ts');
    for (const name of ['qase_case_bulk_create', 'tms/qase_case_update', 'mcp__tms__qase_run_create', 'qase_api', 'addOrEditJiraIssueComment', 'jira-transitionJiraIssue', 'edit']) {
      expect(matches(pattern, name), name).toBe(true);
    }
  });

  it('validates after file-editing tools, not after reads or shell commands', () => {
    const pattern = matcherOf('postToolUse', 'validate-after-edit.ts');
    for (const name of ['edit', 'create', 'str_replace_editor', 'apply_patch']) expect(matches(pattern, name), name).toBe(true);
    for (const name of ['view', 'bash', 'grep', 'glob']) expect(matches(pattern, name), name).toBe(false);
  });

  it('runs the commands guard before every tool call, whatever the shell tool is called', () => {
    const pattern = matcherOf('preToolUse', 'guard-human-commands.ts');
    for (const name of ['powershell', 'bash', 'shell', 'run_in_terminal', 'execute', 'runCommands']) expect(matches(pattern, name), name).toBe(true);
  });

  it('runs the internals guard before every tool call', () => {
    const pattern = matcherOf('preToolUse', 'guard-demo-internals.ts');
    for (const name of ['view', 'grep', 'glob', 'powershell', 'bash', 'edit', 'jira-getJiraIssue', 'tms/qase_case_bulk_create']) {
      expect(matches(pattern, name), name).toBe(true);
    }
  });
});

describe('validate-after-edit hook', () => {
  const dir = join(REPO_ROOT, 'test-design', 'ZZZ-1');
  const file = join(dir, 'test-cases.yaml');

  beforeAll(() => {
    mkdirSync(dir, { recursive: true });
    writeFileSync(file, 'ticket: ZZZ-1\ntitle: Broken on purpose\nstatus: draft\n', 'utf8');
  });
  afterAll(() => rmSync(dir, { recursive: true, force: true }));

  it('reports validation errors of an edited test-case file as additionalContext', () => {
    const event = { toolName: 'edit', toolArgs: JSON.stringify({ path: file, old_str: 'a', new_str: 'b' }), cwd: REPO_ROOT };
    const { status, json } = runHook('validate-after-edit.ts', JSON.stringify(event));
    expect(status).toBe(0);
    expect(json.additionalContext).toContain('test-design/ZZZ-1/test-cases.yaml has');
    expect(json.additionalContext).toContain("must have required property 'suite'");
  });

  it('passes warnings back too, so the agent hears about the case cap while it writes', () => {
    const example = readFileSync(join(REPO_ROOT, '.github', 'skills', 'cover-story', 'assets', 'example-test-cases.yaml'), 'utf8');
    const doc = parseYaml(example.replaceAll('RET-12', 'ZZZ-1'));
    doc.acceptance_criteria = doc.acceptance_criteria.slice(0, 1);
    for (const tc of doc.cases) tc.covers = ['AC-1'];
    writeFileSync(file, stringifyYaml(doc), 'utf8');
    const event = { toolName: 'create', toolArgs: { path: file } };
    const { json } = runHook('validate-after-edit.ts', JSON.stringify(event));
    expect(json.additionalContext).toMatch(/cases for 1 acceptance criteria/);
    expect(json.additionalContext).toContain('Fix the warnings');
    writeFileSync(file, 'ticket: ZZZ-1\ntitle: Broken on purpose\nstatus: draft\n', 'utf8');
  });

  it('validates the file a patch edits, but not a file that is only mentioned or merely looks alike', () => {
    const patch = { toolName: 'apply_patch', toolArgs: { input: '*** Begin Patch\n*** Update File: test-design/ZZZ-1/test-cases.yaml\n@@\n-a\n+b\n*** End Patch' } };
    expect(runHook('validate-after-edit.ts', JSON.stringify(patch)).json.additionalContext).toContain('ZZZ-1/test-cases.yaml has');
    const mention = { toolName: 'edit', toolArgs: { path: join(dir, 'analysis.md'), new_str: 'Cases in test-design/ZZZ-1/test-cases.yaml' } };
    expect(runHook('validate-after-edit.ts', JSON.stringify(mention)).json).toEqual({});
    const backup = { toolName: 'create', toolArgs: { path: `${file}.bak` } };
    expect(runHook('validate-after-edit.ts', JSON.stringify(backup)).json).toEqual({});
    const notYet = { toolName: 'create', toolArgs: { path: join(REPO_ROOT, 'test-design', 'ZZZ-2', 'test-cases.yaml') } };
    expect(runHook('validate-after-edit.ts', JSON.stringify(notYet)).json).toEqual({});
  });

  it('stays silent for other files and for unreadable input', () => {
    const other = { toolName: 'edit', toolArgs: { path: join(REPO_ROOT, 'README.md') } };
    expect(runHook('validate-after-edit.ts', JSON.stringify(other)).json).toEqual({});
    const broken = runHook('validate-after-edit.ts', 'not json');
    expect(broken.status).toBe(0);
    expect(broken.json).toEqual({});
  });
});

describe('guard-shared-writes hook', () => {
  /** Runs the guard on one tool name. `config` replaces config/shared-systems.json, for the failure cases. */
  function guard(toolName: string, env: Record<string, string> = {}, config?: string) {
    const result = spawnSync(process.execPath, [join(REPO_ROOT, '.github', 'hooks', 'scripts', 'guard-shared-writes.ts'), ...(config ? [config] : [])], {
      input: JSON.stringify({ toolName, toolArgs: '{}', cwd: REPO_ROOT }),
      cwd: REPO_ROOT,
      env: { ...process.env, ...env },
      encoding: 'utf8',
    });
    expect(result.status, toolName).toBe(0);
    return JSON.parse(result.stdout);
  }

  // The same tools, spelled the way each client names MCP tools, and without any server prefix.
  const TMS_WRITES = ['tms-qase_suite_create', 'tms/qase_case_update', 'mcp__tms__qase_run_create', 'qase_case_bulk_create'];
  const JIRA_WRITES = ['jira-addOrEditJiraIssueComment', 'jira/transitionJiraIssue', 'mcp__jira__addOrEditJiraIssueComment', 'addOrEditJiraIssueComment', 'transitionJiraIssue'];
  const READS = [
    'tms-qase_list', 'tms/qase_get', 'mcp__tms__qase_project_context', 'qase_list',
    'jira-getJiraIssue', 'jira/listJiraIssueComments', 'mcp__jira__searchJiraIssuesUsingJql', 'getAccessibleAtlassianResources',
  ];

  it('asks before every write to the TMS or Jira, however the client spells the tool', () => {
    for (const name of [...TMS_WRITES, ...JIRA_WRITES]) {
      const json = guard(name);
      expect(json.permissionDecision, name).toBe('ask');
      expect(json.permissionDecisionReason).toContain(name);
    }
    expect(guard('tms-qase_case_update').permissionDecisionReason).toContain('Confirm this change to the test management system.');
    expect(guard('jira-transitionJiraIssue').permissionDecisionReason).toContain('Jira');
  });

  it('asks for a tool it has never heard of, so a bigger real server cannot write unnoticed', () => {
    // The real Qase and Atlassian servers have many more tools than the mocks.
    for (const name of ['qase_api', 'tms-qase_api', 'tms/qase_case_delete', 'qase_run_complete', 'jira-createJiraIssue', 'editJiraIssue', 'jira/updateConfluencePage']) {
      expect(guard(name).permissionDecision, name).toBe('ask');
    }
    // The real server's own read tools (its readOnlyHint, checked 2026-12-07) go through without a question.
    for (const name of ['tms-qql_search', 'qase_tool_help', 'tms/qase_review_list']) {
      expect(guard(name), name).toEqual({});
    }
  });

  it('lets reads and every other tool through without a decision', () => {
    for (const name of [...READS, 'view', 'edit', 'create', 'powershell', 'bash', 'grep', 'glob', 'task', 'skill', 'sql']) {
      expect(guard(name), name).toEqual({});
    }
  });

  it('has no switch that lets a write through unasked', () => {
    // The earlier setup had one for headless publishing. Publishing is a script now, and a person starts or confirms it.
    const env = { QA_DEMO_ALLOW_TMS_WRITES: '1', QA_FLOW_STAGE: 'design' };
    for (const name of [...TMS_WRITES, ...JIRA_WRITES]) expect(guard(name, env).permissionDecision, name).toBe('ask');
  });

  it('gets stricter, not looser, when its config cannot be read', () => {
    const missing = join(REPO_ROOT, 'config', 'no-such-file.json');
    for (const name of [...TMS_WRITES, ...JIRA_WRITES, ...READS]) expect(guard(name, {}, missing).permissionDecision, name).toBe('ask');
    for (const name of ['view', 'edit', 'powershell', 'task']) expect(guard(name, {}, missing), name).toEqual({});
    // A file that parses but isn't the expected shape counts as unreadable too.
    expect(guard('tms-qase_list', {}, join(REPO_ROOT, 'package.json')).permissionDecision).toBe('ask');
  });

  it('understands the VS Code event shape, and never fails', () => {
    const vscode = runHook('guard-shared-writes.ts', JSON.stringify({ tool_name: 'mcp_tms_qase_case_update', tool_input: {} }));
    expect(vscode.json.permissionDecision).toBe('ask');
    for (const stdin of ['garbage', '', 'null', '{}', '{"toolName": 42}']) {
      const result = runHook('guard-shared-writes.ts', stdin);
      expect(result.status, stdin).toBe(0);
      expect(result.json, stdin).toEqual({});
    }
  });
});

describe('guard-demo-internals hook', () => {
  /** Runs the guard on one tool call, sent the way the Copilot CLI sends it: toolArgs as a JSON string. */
  function guard(toolName: string, args: Record<string, unknown>, env: Record<string, string> = {}) {
    const event = { toolName, toolArgs: JSON.stringify(args), cwd: REPO_ROOT };
    const result = runHook('guard-demo-internals.ts', JSON.stringify(event), env);
    expect(result.status).toBe(0);
    return result.json;
  }

  it('denies tool calls that reach the demo machinery, however the path is spelled', () => {
    const calls: Array<[string, Record<string, unknown>]> = [
      ['view', { path: join(REPO_ROOT, 'docs', 'real-tools.md') }],
      ['view', { path: 'docs' }],
      ['view', { path: 'MOCK-DATA/jira/SCRUM-12.md' }],
      ['view', { path: 'test-design/../tests/hooks.test.ts' }],
      ['grep', { pattern: 'unreachable', paths: [join(REPO_ROOT, '.github'), join(REPO_ROOT, 'docs')] }],
      ['grep', { pattern: 'cap', paths: ['{docs,tests}'] }],
      ['grep', { pattern: 'cap', paths: ['.github'], glob: 'docs/**' }],
      ['glob', { pattern: 'mcp-servers/**/*.ts' }],
      ['powershell', { command: 'Get-Content mock-data\\jira\\SCRUM-12.md', description: 'Read the ticket' }],
      ['powershell', { command: `Get-Content "${join(REPO_ROOT, 'docs', 'real-tools.md')}"` }],
      ['bash', { command: 'git show HEAD:docs/real-tools.md' }],
      ['edit', { path: 'tests/hooks.test.ts', old_str: 'a', new_str: 'b' }],
    ];
    for (const [toolName, args] of calls) {
      const json = guard(toolName, args);
      expect(json.permissionDecision, `${toolName} ${JSON.stringify(args)}`).toBe('deny');
      expect(json.permissionDecisionReason).toContain('Carry on with your task');
    }
  });

  it('denies a content search of the whole repository and says where to search instead', () => {
    for (const args of [{ pattern: 'cap' }, { pattern: 'cap', paths: ['.'] }, { pattern: 'cap', path: REPO_ROOT }, { pattern: 'cap', paths: ['**'] }]) {
      const json = guard('grep', args);
      expect(json.permissionDecision, JSON.stringify(args)).toBe('deny');
      expect(json.permissionDecisionReason).toContain('Search a specific folder');
    }
  });

  it('allows the work the agents are meant to do', () => {
    const calls: Array<[string, Record<string, unknown>]> = [
      ['view', { path: join(REPO_ROOT, '.github', 'skills', 'cover-story', 'SKILL.md') }],
      ['view', { path: REPO_ROOT }],
      ['view', { path: 'README.md' }],
      ['view', { path: join(REPO_ROOT, '..', 'another-project', 'docs', 'notes.md') }],
      ['create', { path: 'test-design/SCRUM-12/analysis.md', file_text: 'Nothing in docs/ or tests/ applies.' }],
      ['grep', { pattern: 'tests', paths: ['.github', 'test-design'], glob: '**/*.md' }],
      ['glob', { pattern: '**/*.yaml' }],
      ['powershell', { command: 'npm run validate -- test-design/SCRUM-12/test-cases.yaml', description: 'Validate, as the docs and tests say' }],
      ['powershell', { command: 'npm run design:init -- SCRUM-12; npm test' }],
      ['jira-getJiraIssue', { cloudId: 'mock', issueIdOrKey: 'SCRUM-12' }],
    ];
    for (const [toolName, args] of calls) expect(guard(toolName, args), `${toolName} ${JSON.stringify(args)}`).toEqual({});
  });

  it('understands the VS Code event shape too', () => {
    const event = { tool_name: 'read_file', tool_input: { filePath: join(REPO_ROOT, 'mock-data', 'tms-seed.json') }, cwd: REPO_ROOT };
    expect(runHook('guard-demo-internals.ts', JSON.stringify(event)).json.permissionDecision).toBe('deny');
  });

  it('reads the file headers of a patch, and not the content it writes', () => {
    // apply_patch is a custom tool: the CLI sends the patch as raw text, not as JSON. Three of four design
    // runs on a Copilot model were stopped here, because their analysis had the word "Tests" in a table.
    const patch = (target: string, body: string) =>
      `*** Begin Patch\n*** Add File: ${target}\n${body.split('\n').map((line) => `+${line}`).join('\n')}\n*** End Patch`;
    const prose = '| Code length | Boundary value analysis | Tests minimum/maximum length |\nSee the docs for the rest; mock-data is not used.';
    const raw = (toolArgs: string) =>
      runHook('guard-demo-internals.ts', JSON.stringify({ toolName: 'apply_patch', toolArgs, cwd: REPO_ROOT })).json;

    const allowed = [patch('test-design/SCRUM-12/analysis.md', prose), patch(join(REPO_ROOT, 'test-design', 'SCRUM-12', 'analysis.md'), prose)];
    for (const text of allowed) {
      expect(raw(text), 'raw text').toEqual({});
      expect(raw(JSON.stringify(text)), 'a JSON string').toEqual({});
      expect(guard('apply_patch', { input: text }), 'an object').toEqual({});
    }

    for (const target of ['docs/real-tools.md', 'tests/hooks.test.ts', join(REPO_ROOT, 'mock-data', 'tms-seed.json')]) {
      expect(raw(patch(target, 'x')).permissionDecision, target).toBe('deny');
      expect(guard('apply_patch', { input: patch(target, 'x') }).permissionDecision, target).toBe('deny');
    }
    const move = '*** Begin Patch\n*** Update File: README.md\n*** Move to: docs/readme.md\n@@\n-a\n+b\n*** End Patch';
    expect(raw(move).permissionDecision).toBe('deny');
    // Raw text that is no patch is still read as a command line.
    expect(raw('Get-Content docs\\real-tools.md').permissionDecision).toBe('deny');
  });

  it('can be switched off, and never fails', () => {
    expect(guard('view', { path: 'docs/real-tools.md' }, { QA_DEMO_ALLOW_INTERNALS: '1' })).toEqual({});
    for (const stdin of ['garbage', '', 'null', '{"toolArgs": 42}']) {
      const result = runHook('guard-demo-internals.ts', stdin);
      expect(result.status, stdin).toBe(0);
      expect(result.json, stdin).toEqual({});
    }
  });
});

describe('guard-human-commands hook', () => {
  function guard(toolName: string, args: Record<string, unknown> | string) {
    const event = { toolName, toolArgs: typeof args === 'string' ? args : JSON.stringify(args), cwd: REPO_ROOT };
    const result = runHook('guard-human-commands.ts', JSON.stringify(event));
    expect(result.status).toBe(0);
    return result.json;
  }

  it('denies approving a design, however the command is spelled', () => {
    const commands = [
      'npm run design:approve -- SCRUM-12',
      'npm run design:approve -- SCRUM-12 --by "Olena Kravets"',
      'npm.cmd run --silent design:approve -- SCRUM-12',
      'cd C:\\work\\repo; npm run-script design:approve SCRUM-12',
      'node scripts/approve-design.ts SCRUM-12',
      'node .\\scripts\\approve-design.ts SCRUM-12',
      'node --input-type=module -e "import(\'./scripts/lib/approval.ts\').then(m => console.log(m.contentHash))"',
      'npm run validate && NPM RUN DESIGN:APPROVE -- SCRUM-12',
    ];
    for (const command of commands) {
      const json = guard('powershell', { command, description: 'Approve the design' });
      expect(json.permissionDecision, command).toBe('deny');
      expect(json.permissionDecisionReason, command).toContain('human review step');
      expect(json.permissionDecisionReason, command).toContain("don't write `status`, `reviewed_by` or `approval`");
    }
  });

  it('denies the other commands that are a person\'s to run, and names the command', () => {
    const commands: Array<[string, string]> = [
      ['npm run flow -- SCRUM-12', 'npm run flow'],
      ['npm run flow -- SCRUM-12 --publish', 'npm run flow'],
      ['node scripts/flow.ts SCRUM-12', 'npm run flow'],
      ['npm run demo:reset -- --all', 'npm run demo:reset'],
      ['node scripts/reset-demo.ts', 'npm run demo:reset'],
      ['npm run mcp -- real', 'npm run mcp'],
      ['npm run global:install', 'npm run global:install'],
      ['cd automation/ui-ts; npm run auth', 'npm run auth'],
      // The root alias, and what it runs: the same sign-in from the repository root.
      ['npm run auth', 'npm run auth'],
      ['npm --prefix automation/ui-ts run auth', 'npm run auth'],
      ['npm.cmd run auth', 'npm run auth'],
    ];
    for (const [command, named] of commands) {
      const json = guard('bash', { command });
      expect(json.permissionDecision, command).toBe('deny');
      expect(json.permissionDecisionReason, command).toContain(`\`${named}\` is a command a person runs`);
      expect(json.permissionDecisionReason, command).toContain('Tell the user the command');
    }
  });

  it('lets the commands of the QA steps through, and everything that is not a shell command', () => {
    const calls: Array<[string, Record<string, unknown>]> = [
      ['powershell', { command: 'npm run design:init -- SCRUM-12' }],
      ['powershell', { command: 'cd automation/ui-ts; npx playwright test specs/product-filters.spec.ts --project=chromium' }],
      ['powershell', { command: 'npm run validate -- test-design/SCRUM-12/test-cases.yaml' }],
      ['powershell', { command: 'npm run design:review -- SCRUM-12' }],
      ['powershell', { command: 'npm run design:csv -- SCRUM-12 --semicolon' }],
      ['powershell', { command: 'npm test; npm run check' }],
      // The root scripts that run the automation are QA steps too.
      ['powershell', { command: 'npm run doctor' }],
      ['powershell', { command: 'npm run test:ui -- specs/product-search.spec.ts' }],
      ['powershell', { command: 'npm run test:api -- -Dtest=ProductSearchApiTest' }],
      ['powershell', { command: 'npm run ui:install; npm run report:ui' }],
      ['bash', { command: 'git status && git diff -- test-design/SCRUM-12' }],
      ['bash', { command: 'cat scripts/lib/flow-notes.md; ls scripts/flowchart' }],
      // Prose that mentions a command is not a command: file contents and descriptions are never read.
      ['create', { path: 'test-design/SCRUM-12/analysis.md', file_text: 'The reviewer runs npm run design:approve -- SCRUM-12.' }],
      ['powershell', { command: 'npm run validate', description: 'Validate before the user runs npm run design:approve' }],
      ['view', { path: 'scripts/approve-design.ts' }],
      ['jira-getJiraIssue', { issueIdOrKey: 'SCRUM-12' }],
    ];
    for (const [toolName, args] of calls) expect(guard(toolName, args), `${toolName} ${JSON.stringify(args)}`).toEqual({});
  });

  it('takes a patch for file content, not for a command', () => {
    // apply_patch sends the patch as raw text. What it writes may name a command without running it.
    const patch = '*** Begin Patch\n*** Add File: test-design/SCRUM-12/analysis.md\n+Approve with npm run design:approve -- SCRUM-12, then npm run flow -- SCRUM-12.\n*** End Patch';
    expect(guard('apply_patch', patch)).toEqual({});
    expect(guard('apply_patch', { input: patch })).toEqual({});
    expect(guard('apply_patch', { command: patch })).toEqual({});
  });

  it('asks the user before a publish that writes, and lets the plan through', () => {
    const writes = [
      'npm run design:publish -- SCRUM-12 --write',
      'npm run design:publish -- SCRUM-12 --accept-ticket-change --write',
      'npm.cmd run design:publish -- --write SCRUM-12',
      'node scripts/publish-design.ts SCRUM-12 --write',
    ];
    for (const command of writes) {
      const json = guard('powershell', { command });
      expect(json.permissionDecision, command).toBe('ask');
      expect(json.permissionDecisionReason, command).toContain('which the whole team shares');
      // A chat retells the plan, and once got a step wrong: the question sends the person to the command's own output.
      expect(json.permissionDecisionReason, command).toContain('Read it as the command printed it, without --write');
      expect(json.permissionDecisionReason, command).toContain('the steps that leave the TMS');
    }
    for (const command of ['npm run design:publish -- SCRUM-12', 'node scripts/publish-design.ts SCRUM-12 --project SHOPQA', 'npm run validate -- --write-nothing']) {
      expect(guard('powershell', { command }), command).toEqual({});
    }
    // A denied command stays denied when a publish is on the same line.
    expect(guard('bash', { command: 'npm run design:approve -- SCRUM-12 && npm run design:publish -- SCRUM-12 --write' }).permissionDecision).toBe('deny');
  });

  it('understands the VS Code event shape and a bare command string, and never fails', () => {
    const vscode = { tool_name: 'run_in_terminal', tool_input: { command: 'npm run design:approve -- SCRUM-12', explanation: 'Approve' }, cwd: REPO_ROOT };
    expect(runHook('guard-human-commands.ts', JSON.stringify(vscode)).json.permissionDecision).toBe('deny');
    expect(guard('shell', 'npm run demo:reset').permissionDecision).toBe('deny');
    for (const stdin of ['garbage', '', 'null', '{"toolArgs": 42}']) {
      const result = runHook('guard-human-commands.ts', stdin);
      expect(result.status, stdin).toBe(0);
      expect(result.json, stdin).toEqual({});
    }
  });
});
