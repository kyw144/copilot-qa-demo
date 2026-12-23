// npm run doctor: each check against a machine described by fake probes, then the real script once.
import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { isAbsolute, join, relative } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  checkJava,
  checkSavedLogin,
  checkUiBrowser,
  javaMajor,
  report,
  runChecks,
  type Probes,
  type Result,
} from '../scripts/doctor.mjs';
import { REPO_ROOT } from '../mcp-servers/shared/state.ts';

const NOW = Date.parse('2026-12-08T09:00:00Z');
const real = (path: string) => readFileSync(join(REPO_ROOT, path), 'utf8');
const rootDeps = Object.keys({ ...JSON.parse(real('package.json')).dependencies, ...JSON.parse(real('package.json')).devDependencies });
const AUTH_STATE = 'automation/ui-ts/playwright/.auth/customer.json';

interface Machine {
  node?: string;
  platform?: string;
  env?: Record<string, string>;
  /** Files by path relative to the repository root (or absolute), with their content. */
  files?: Record<string, string | undefined>;
  /** Commands by name: what they print, or null when they aren't installed. */
  commands?: Record<string, string | null>;
}

/** A machine where everything is set up, changed by `machine`. */
function probes(machine: Machine = {}): Probes {
  const files: Record<string, string | undefined> = {
    'package.json': real('package.json'),
    '.mcp.json': real('.mcp.json'),
    'config/mcp-servers.json': real('config/mcp-servers.json'),
    'automation/ui-ts/package.json': real('automation/ui-ts/package.json'),
    'automation/ui-ts/node_modules/@playwright/test/package.json': JSON.stringify({ version: JSON.parse(real('automation/ui-ts/package.json')).devDependencies['@playwright/test'] }),
    [AUTH_STATE]: JSON.stringify({ cookies: [], origins: [] }),
    'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe': '',
    ...Object.fromEntries(rootDeps.map((name) => [`node_modules/${name}/package.json`, '{}'])),
    ...machine.files,
  };
  const key = (path: string) => (isAbsolute(path) && path.startsWith(REPO_ROOT) ? relative(REPO_ROOT, path) : path).replaceAll('\\', '/');
  const table = new Map(Object.entries(files).flatMap(([path, content]) => (content === undefined ? [] : [[key(path), content] as const])));
  const commands: Record<string, string | null> = {
    copilot: 'GitHub Copilot CLI 1.0.122.\n',
    java: 'openjdk version "21.0.5" 2024-10-15 LTS\n',
    mvn: 'Apache Maven 3.9.16 (2bdd9fd)\n',
    npm: '0.0.86\n',
    node: 'true\n',
    ...machine.commands,
  };
  return {
    root: REPO_ROOT,
    platform: machine.platform ?? 'win32',
    env: { PROGRAMFILES: 'C:\\Program Files', QASE_API_TOKEN: 'test-only', ...machine.env },
    nodeVersion: machine.node ?? '24.15.0',
    now: () => NOW,
    exists: (path) => table.has(key(path)),
    read: (path) => {
      const content = table.get(key(path));
      if (content === undefined) throw new Error(`ENOENT ${path}`);
      return content;
    },
    mtime: () => NOW - 3 * 3_600_000,
    run: async (command) => {
      const out = commands[command];
      return out === null || out === undefined ? { code: null, out: `${command}: not found` } : { code: 0, out };
    },
    fetchStatus: async () => 200,
  };
}

const all = async (machine?: Machine) => (await runChecks(probes(machine), { offline: true })).flatMap((s) => s.results);
const find = (results: Result[], text: string) => results.find((r) => r.label.includes(text));

describe('npm run doctor', () => {
  it('on a machine where everything is set up: all green, exit code 0', async () => {
    const sections = await runChecks(probes(), { offline: true });
    const results = sections.flatMap((s) => s.results);
    expect(results.filter((r) => r.status === 'fail' || r.status === 'warn'), JSON.stringify(results, null, 1)).toEqual([]);
    const { text, exitCode } = report(sections);
    expect(exitCode).toBe(0);
    expect(text).toContain('Jira Cloud: MCP configured');
    expect(text).toContain('Qase: MCP configured');
    expect(text).toContain('GitHub Copilot CLI 1.0.122\n');
  });

  it('fails on a Node that cannot run the TypeScript files', async () => {
    const results = await all({ node: '20.11.1' });
    expect(find(results, 'Node.js 20.11.1')?.status).toBe('fail');
    expect(report([{ title: '', results }]).exitCode).toBe(1);
  });

  it('fails before npm install, and says to run it', async () => {
    const results = await all({ files: { 'node_modules/@modelcontextprotocol/sdk/package.json': undefined } });
    const install = find(results, 'npm install');
    expect(install?.status).toBe('fail');
    expect(install?.detail).toContain('@modelcontextprotocol/sdk');
    expect(install?.fix).toEqual(['npm install']);
  });

  it('fails on a missing MCP entry and tells the user how to restore the real one', async () => {
    const mcp = JSON.parse(real('.mcp.json'));
    delete mcp.mcpServers.tms;
    const results = await all({ files: { '.mcp.json': JSON.stringify(mcp) } });
    expect(find(results, 'Qase')).toMatchObject({ status: 'fail', fix: ['npm run mcp -- tms=qase'] });
  });

  it('warns about a missing Qase token', async () => {
    const results = await all({ env: { QASE_API_TOKEN: '' } });
    const tms = find(results, 'Qase');
    expect(tms?.status).toBe('warn');
    expect(tms?.fix?.join('\n')).toContain('QASE_API_TOKEN');
  });

  it('only warns when Copilot, Java, Maven or a browser is missing: the design flow works without them', async () => {
    const results = await all({ commands: { copilot: null, java: null, mvn: null, node: 'false\n' }, files: { 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe': undefined } });
    for (const label of ['Copilot CLI not found', 'Java not found', 'Maven not found', 'No browser set up']) {
      expect(find(results, label)?.status, label).toBe('warn');
    }
    expect(find(results, 'Copilot CLI')?.fix?.[0]).toBe('npm install -g @github/copilot');
    expect(report([{ title: '', results }]).exitCode).toBe(0);
  });

  it('reads the Java version the way each JDK prints it, and wants 21 or later', async () => {
    expect(javaMajor('openjdk version "25.0.5.1" 2026-11-17 LTS')).toBe(25);
    expect(javaMajor('java version "1.8.0_402"')).toBe(8);
    expect(javaMajor('openjdk version "21" 2023-09-19')).toBe(21);
    expect((await checkJava(probes({ commands: { java: 'openjdk version "17.0.9" 2023-10-17' } }))).label).toContain('Java 17 is too old');
  });

  it('points at an installed Chrome or Edge when Playwright has no browser of its own, in the shell the user has', async () => {
    const windows = await checkUiBrowser(probes({ commands: { node: 'false\n' } }), true);
    expect(windows.status).toBe('warn');
    expect(windows.fix?.[0]).toMatch(/^\$env:PLAYWRIGHT_CHANNEL = "chrome"/);
    const linux = await checkUiBrowser(probes({ platform: 'linux', commands: { node: 'false\n' }, files: { '/usr/bin/microsoft-edge': '' } }), true);
    expect(linux.fix?.[0]).toBe('export PLAYWRIGHT_CHANNEL=msedge');
    expect((await checkUiBrowser(probes({ env: { PLAYWRIGHT_CHANNEL: 'chrome' } }), false)).status).toBe('ok');
    expect((await checkUiBrowser(probes({ env: { PLAYWRIGHT_CHANNEL: 'msedge' } }), false)).status).toBe('warn');
  });

  it('says how a person saves the login for playwright-auth, and notices when it has expired', () => {
    const missing = checkSavedLogin(probes({ files: { [AUTH_STATE]: undefined } }));
    expect(missing.status).toBe('warn');
    expect(missing.fix?.join('\n')).toContain('npm run auth');
    expect(missing.fix?.join('\n')).toContain('TOOLSHOP_EMAIL');
    // Secrets are never suggested as permanent user variables.
    expect(missing.fix?.join('\n')).not.toContain('SetEnvironmentVariable("TOOLSHOP_PASSWORD"');

    const jwt = (exp: number) => `x.${Buffer.from(JSON.stringify({ exp })).toString('base64url')}.y`;
    const state = (exp: number) => JSON.stringify({ origins: [{ origin: 'https://practicesoftwaretesting.com', localStorage: [{ name: 'auth-token', value: jwt(exp) }] }] });
    expect(checkSavedLogin(probes({ files: { [AUTH_STATE]: state(NOW / 1000 - 60) } })).label).toContain('expired');
    expect(checkSavedLogin(probes({ files: { [AUTH_STATE]: state(NOW / 1000 + 3600) } }))).toMatchObject({ status: 'ok', label: expect.stringContaining('saved 3 h ago') });
  });

  it('runs on this machine, offline, without failing the design flow', () => {
    const result = spawnSync(process.execPath, [join(REPO_ROOT, 'scripts', 'doctor.mjs'), '--offline'], { cwd: REPO_ROOT, encoding: 'utf8', timeout: 60_000 });
    expect(result.stdout).toContain('Design flow');
    expect(result.stdout).toContain('Jira Cloud: MCP configured');
    expect(result.status, result.stdout + result.stderr).toBe(0);
  }, 60_000);
});

describe('root scripts', () => {
  const scripts = JSON.parse(real('package.json')).scripts as Record<string, string>;

  it('run the automation from the repository root', () => {
    expect(scripts['test:ui']).toContain('--prefix automation/ui-ts');
    expect(scripts['test:api']).toContain('-f automation/api-java/pom.xml');
    expect(scripts.doctor).toBe('node scripts/doctor.mjs');
  });

  it('every script that saves a signed-in session is one the guard hook denies to Copilot', () => {
    const signIn = Object.entries(scripts).filter(([, command]) => /\brun auth\b|--project[= ]setup/.test(command));
    expect(signIn.map(([name]) => name)).toEqual(['auth']);
    for (const [name] of signIn) {
      const event = { toolName: 'powershell', toolArgs: JSON.stringify({ command: `npm run ${name}` }), cwd: REPO_ROOT };
      const hook = spawnSync(process.execPath, [join(REPO_ROOT, '.github', 'hooks', 'scripts', 'guard-human-commands.ts')], { input: JSON.stringify(event), encoding: 'utf8' });
      expect(JSON.parse(hook.stdout).permissionDecision, name).toBe('deny');
    }
  });
});
