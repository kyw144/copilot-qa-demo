// npm run doctor: checks what this repository needs on a new machine and says how to fix each gap.
//
//   npm run doctor              all checks
//   npm run doctor -- --offline skip the checks that need the internet
//
// Exit code 1 when local setup blocks the design flow: Node too old, `npm install` not done, or a
// missing MCP entry. These checks don't sign in to Jira or validate the Qase token against the service.
//
// Plain JavaScript with only node: imports at the top, on purpose: it has to run, and say what's wrong,
// on a Node too old for TypeScript files and before `npm install`.

import { spawn } from 'node:child_process';
import { existsSync, readFileSync, statSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

export const REPO_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const UI_DIR = 'automation/ui-ts';
const API_DIR = 'automation/api-java';
const MIN_NODE = [22, 18];
const MIN_JAVA = 21;

/** @typedef {'ok' | 'warn' | 'fail' | 'info'} Status */
/** @typedef {{ status: Status, label: string, detail?: string, fix?: string[] }} Result */

// ---------------------------------------------------------------------------------------------- probes

/**
 * Runs a command and resolves with its exit code and output; never rejects. On Windows, npm, npx, mvn
 * and copilot are .cmd shims that only start through a shell, so the (fixed, trusted) command line is
 * joined and run there.
 * @returns {Promise<{ code: number | null, out: string }>}
 */
export function run(command, args = [], { cwd = REPO_ROOT, timeoutMs = 20_000 } = {}) {
  return new Promise((done) => {
    let out = '';
    let child;
    try {
      // node itself is an .exe: started directly, its arguments need no quoting for a shell.
      child =
        command === 'node'
          ? spawn(process.execPath, args, { cwd, windowsHide: true })
          : process.platform === 'win32'
            ? spawn([command, ...args].join(' '), { cwd, shell: true, windowsHide: true })
            : spawn(command, args, { cwd });
    } catch (e) {
      done({ code: null, out: String(e) });
      return;
    }
    const timer = setTimeout(() => {
      child.kill();
      done({ code: null, out: `${out}\n(timed out after ${timeoutMs / 1000} s)` });
    }, timeoutMs);
    child.stdout?.on('data', (chunk) => (out += chunk));
    child.stderr?.on('data', (chunk) => (out += chunk));
    child.on('error', (e) => {
      clearTimeout(timer);
      done({ code: null, out: String(e) });
    });
    child.on('close', (code) => {
      clearTimeout(timer);
      done({ code, out });
    });
  });
}

/** The real machine. Tests pass their own. */
export function realProbes() {
  return {
    root: REPO_ROOT,
    platform: process.platform,
    env: process.env,
    nodeVersion: process.versions.node,
    now: () => Date.now(),
    exists: (path) => existsSync(path),
    read: (path) => readFileSync(path, 'utf8'),
    mtime: (path) => statSync(path).mtimeMs,
    run,
    fetchStatus,
  };
}

async function fetchStatus(url) {
  try {
    const response = await fetch(url, { method: 'GET', signal: AbortSignal.timeout(10_000) });
    return response.status;
  } catch (e) {
    return `${e.cause?.code ?? e.name ?? 'error'}`;
  }
}

// ---------------------------------------------------------------------------------------------- helpers

/** "24.15.0" → [24, 15, 0] */
export const versionParts = (version) => String(version).replace(/^v/, '').split(/[.+-]/).map((part) => Number.parseInt(part, 10) || 0);

/** a >= b, compared part by part. */
export function atLeast(version, minimum) {
  const parts = versionParts(version);
  for (let i = 0; i < minimum.length; i++) {
    if ((parts[i] ?? 0) !== minimum[i]) return (parts[i] ?? 0) > minimum[i];
  }
  return true;
}

/** The major Java version from `java -version` output: 'version "21.0.2"' → 21, 'version "1.8.0_402"' → 8. */
export function javaMajor(output) {
  const match = /version "([^"]+)"/.exec(output);
  if (!match) return undefined;
  const [first, second] = versionParts(match[1]);
  return first === 1 ? second : first;
}

const firstLine = (text) => String(text).trim().split(/\r?\n/)[0]?.trim() ?? '';

/** How to set an environment variable in the shell this platform most likely uses. */
export const setEnv = (platform, name, value, { persist = false } = {}) =>
  platform === 'win32'
    ? `$env:${name} = "${value}"${persist ? `   (PowerShell; to keep it: [Environment]::SetEnvironmentVariable("${name}", "${value}", "User"))` : ''}`
    : `export ${name}=${value}`;

function readJson(probes, relativePath) {
  try {
    return JSON.parse(probes.read(join(probes.root, relativePath)));
  } catch {
    return undefined;
  }
}

/** Installed browsers Playwright can use through PLAYWRIGHT_CHANNEL. */
export function installedBrowsers(probes) {
  const { platform, env, exists } = probes;
  const candidates = {
    win32: {
      chrome: [env.PROGRAMFILES, env['PROGRAMFILES(X86)'], env.LOCALAPPDATA].filter(Boolean).map((base) => join(base, 'Google', 'Chrome', 'Application', 'chrome.exe')),
      msedge: [env['PROGRAMFILES(X86)'], env.PROGRAMFILES].filter(Boolean).map((base) => join(base, 'Microsoft', 'Edge', 'Application', 'msedge.exe')),
    },
    darwin: {
      chrome: ['/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'],
      msedge: ['/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge'],
    },
    linux: {
      chrome: ['/opt/google/chrome/chrome', '/usr/bin/google-chrome', '/usr/bin/google-chrome-stable'],
      msedge: ['/opt/microsoft/msedge/msedge', '/usr/bin/microsoft-edge'],
    },
  }[platform] ?? { chrome: [], msedge: [] };
  return Object.entries(candidates)
    .filter(([, paths]) => paths.some((path) => exists(path)))
    .map(([channel]) => channel);
}

// ---------------------------------------------------------------------------------------------- checks

/** @returns {Result} */
export function checkNode(probes) {
  const version = probes.nodeVersion;
  return atLeast(version, MIN_NODE)
    ? { status: 'ok', label: `Node.js ${version}` }
    : {
        status: 'fail',
        label: `Node.js ${version} is too old`,
        detail: `This repository runs TypeScript files directly, which needs Node ${MIN_NODE.join('.')} or later.`,
        fix: ['Install the current LTS from https://nodejs.org (24.x), open a new terminal, then run: npm install'],
      };
}

/** @returns {Result} */
export function checkRootInstall(probes) {
  const pkg = readJson(probes, 'package.json') ?? {};
  const missing = Object.keys({ ...pkg.dependencies, ...pkg.devDependencies }).filter(
    (name) => !probes.exists(join(probes.root, 'node_modules', ...name.split('/'), 'package.json')),
  );
  return missing.length === 0
    ? { status: 'ok', label: 'npm install done' }
    : {
        status: 'fail',
        label: 'npm install not done',
        detail: `Missing in node_modules: ${missing.join(', ')}.`,
        fix: ['npm install'],
      };
}

/** Which named variant of config/mcp-servers.json the server in .mcp.json is, or 'custom'. */
export function mcpVariant(probes, server) {
  const catalog = readJson(probes, 'config/mcp-servers.json') ?? {};
  const mcp = readJson(probes, '.mcp.json') ?? {};
  const config = JSON.stringify(mcp.mcpServers?.[server]);
  if (config === undefined) return { variant: 'missing', config: undefined };
  const variant = Object.entries(catalog[server] ?? {}).find(([, c]) => JSON.stringify(c) === config)?.[0] ?? 'custom';
  return { variant, config: mcp.mcpServers[server] };
}

/** @returns {Result} */
export function checkMcpServer(probes, server, title) {
  const { variant } = mcpVariant(probes, server);
  const preset = server === 'jira' ? 'atlassian' : 'qase';
  const restore = `npm run mcp -- ${server}=${preset}`;
  if (variant === 'missing') {
    return { status: 'fail', label: `${title}: no "${server}" server in .mcp.json`, fix: [restore] };
  }
  if (variant !== preset) {
    return { status: 'info', label: `${title}: custom MCP configuration`, fix: [`Restore the demo entry: ${restore}`] };
  }
  if (server === 'tms' && !probes.env.QASE_API_TOKEN?.trim()) {
    return {
      status: 'warn',
      label: `${title}: QASE_API_TOKEN is not set`,
      fix: [setEnv(probes.platform, 'QASE_API_TOKEN', '<token>')],
    };
  }
  const detail = server === 'jira'
    ? 'Sign in through Copilot and check that it can read a Jira issue.'
    : 'Token present in this process; verify access with qase_list in Copilot.';
  return { status: 'info', label: `${title}: MCP configured`, detail };
}

/** @returns {Promise<Result>} */
export async function checkCopilot(probes) {
  const { code, out } = await probes.run('copilot', ['--version']);
  const trust = 'Start it in this folder and answer yes when it asks to trust the folder: in an untrusted folder Copilot skips the guard hooks. Headless runs need --trust-folder.';
  if (code === 0) return { status: 'ok', label: firstLine(out).replace(/\.$/, '') || 'GitHub Copilot CLI', detail: trust };
  return {
    status: 'warn',
    label: 'GitHub Copilot CLI not found',
    detail: 'Copilot Chat in VS Code works too; the CLI is what the demo and `npm run flow` use.',
    fix: ['npm install -g @github/copilot', 'then: copilot   (sign in with /login, and trust this folder when asked)'],
  };
}

/** @returns {Promise<Result>} */
export async function checkJava(probes) {
  const { code, out } = await probes.run('java', ['-version']);
  const major = code === 0 ? javaMajor(out) : undefined;
  const install = `Install a JDK ${MIN_JAVA} or later (e.g. Microsoft Build of OpenJDK or Eclipse Temurin), set JAVA_HOME to it and put its bin folder on PATH, then open a new terminal`;
  if (major === undefined) return { status: 'warn', label: 'Java not found', detail: `Needed only to run ${API_DIR}.`, fix: [install] };
  if (major < MIN_JAVA) return { status: 'warn', label: `Java ${major} is too old for ${API_DIR}`, detail: `It compiles for Java ${MIN_JAVA}.`, fix: [install] };
  return { status: 'ok', label: `Java ${major}` };
}

/** @returns {Promise<Result>} */
export async function checkMaven(probes) {
  const { code, out } = await probes.run('mvn', ['-v']);
  const version = code === 0 ? /Apache Maven (\S+)/.exec(out)?.[1] : undefined;
  if (!version) {
    return {
      status: 'warn',
      label: 'Maven not found',
      detail: `Needed only to run ${API_DIR}.`,
      fix: ['Install Maven 3.9 or later from https://maven.apache.org/download.cgi, put its bin folder on PATH, then open a new terminal'],
    };
  }
  return { status: 'ok', label: `Maven ${version}` };
}

/** @returns {Result} */
export function checkUiInstall(probes) {
  const pinned = readJson(probes, `${UI_DIR}/package.json`)?.devDependencies?.['@playwright/test'];
  const installed = readJson(probes, `${UI_DIR}/node_modules/@playwright/test/package.json`)?.version;
  if (!installed) return { status: 'warn', label: `${UI_DIR}: packages not installed`, fix: ['npm run ui:install'] };
  if (pinned && installed !== pinned) {
    return { status: 'warn', label: `${UI_DIR}: Playwright ${installed} installed, ${pinned} pinned`, fix: ['npm run ui:install'] };
  }
  return { status: 'ok', label: `${UI_DIR}: Playwright Test ${installed}` };
}

/** @returns {Promise<Result>} */
export async function checkUiBrowser(probes, uiInstalled) {
  const channel = probes.env.PLAYWRIGHT_CHANNEL;
  const browsers = installedBrowsers(probes);
  if (channel) {
    return browsers.includes(channel)
      ? { status: 'ok', label: `UI tests use your installed ${channel} (PLAYWRIGHT_CHANNEL)` }
      : { status: 'warn', label: `PLAYWRIGHT_CHANNEL=${channel}, but no ${channel} was found`, fix: ['Set it to chrome or msedge, whichever you have, or remove it to use Playwright\'s own Chromium'] };
  }
  if (uiInstalled) {
    // Ask Playwright where its own Chromium should be: the folder layout changes between versions.
    const { code, out } = await probes.run('node', ['-e', "const p=require('@playwright/test').chromium.executablePath();console.log(require('fs').existsSync(p))"], { cwd: join(probes.root, UI_DIR) });
    if (code === 0 && out.trim().endsWith('true')) return { status: 'ok', label: "UI tests use Playwright's own Chromium" };
  }
  const useInstalled = browsers.map((name) => setEnv(probes.platform, 'PLAYWRIGHT_CHANNEL', name, { persist: true }));
  return {
    status: 'warn',
    label: 'No browser set up for the UI tests',
    detail: browsers.length ? `Found ${browsers.join(' and ')}; tell Playwright to use it:` : "Playwright's own Chromium isn't installed.",
    fix: [...useInstalled.slice(0, 1), `${browsers.length ? 'or ' : ''}npm --prefix ${UI_DIR} exec -- playwright install chromium`],
  };
}

/** The Playwright MCP servers in .mcp.json: the pinned package and the storage-state file of playwright-auth. */
export function playwrightMcp(probes) {
  const servers = readJson(probes, '.mcp.json')?.mcpServers ?? {};
  const args = (name) => (Array.isArray(servers[name]?.args) ? servers[name].args : []);
  const pkg = args('playwright').find((arg) => arg.startsWith('@playwright/mcp'));
  const state = args('playwright-auth').find((arg) => arg.startsWith('--storage-state='))?.slice('--storage-state='.length);
  const browser = args('playwright').find((arg) => arg.startsWith('--browser='))?.slice('--browser='.length) ?? 'chrome';
  return { pkg, state, browser };
}

/** @returns {Promise<Result>} */
export async function checkPlaywrightMcp(probes, offline) {
  const { pkg, browser } = playwrightMcp(probes);
  if (!pkg) return { status: 'info', label: 'No Playwright MCP server in .mcp.json' };
  // Without --browser it drives an installed Google Chrome ("chrome" channel), not Playwright's own Chromium:
  // that is how it ran on the demo machine, which has no Playwright Chromium.
  const browsers = installedBrowsers(probes);
  if (!browsers.includes(browser)) {
    const other = browsers.find((name) => name !== browser);
    return {
      status: 'warn',
      label: `Playwright MCP: it opens ${browser === 'chrome' ? 'Google Chrome' : browser}, which wasn't found`,
      fix: other
        ? [`In .mcp.json, add "--browser=${other}" to the args of "playwright" and "playwright-auth"`]
        : ['Install Google Chrome, or add "--browser=<chrome|msedge|firefox>" to the args of the Playwright servers in .mcp.json'],
    };
  }
  if (offline) return { status: 'info', label: `Playwright MCP (${pkg}): download not checked (--offline)` };
  const { code, out } = await probes.run('npm', ['view', pkg, 'version'], { timeoutMs: 20_000 });
  return code === 0 && out.trim()
    ? { status: 'ok', label: `Playwright MCP ${pkg} can be downloaded (npx fetches it on first use)` }
    : {
        status: 'warn',
        label: `Playwright MCP ${pkg}: the npm registry didn't answer`,
        detail: firstLine(out) || undefined,
        fix: ['Check the network or the npm proxy (npm config get registry); behind a company registry, ask whether it mirrors @playwright/mcp'],
      };
}

/** Seconds until the JWT in a Playwright storage-state file expires, if it holds one. */
export function tokenExpiry(state, nowMs) {
  for (const origin of state?.origins ?? []) {
    for (const { value } of origin.localStorage ?? []) {
      const payload = /^[\w-]+\.([\w-]+)\.[\w-]+$/.exec(String(value))?.[1];
      if (!payload) continue;
      try {
        const exp = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8')).exp;
        if (typeof exp === 'number') return Math.round(exp - nowMs / 1000);
      } catch {
        /* not a JWT */
      }
    }
  }
  return undefined;
}

const ago = (ms) => {
  const minutes = Math.round(ms / 60_000);
  if (minutes < 120) return `${minutes} min ago`;
  const hours = Math.round(minutes / 60);
  return hours < 48 ? `${hours} h ago` : `${Math.round(hours / 24)} days ago`;
};

/** @returns {Result} */
export function checkSavedLogin(probes) {
  const { state } = playwrightMcp(probes);
  if (!state) return { status: 'info', label: 'No playwright-auth server in .mcp.json' };
  const path = join(probes.root, state);
  const howTo = [
    ...[setEnv(probes.platform, 'TOOLSHOP_EMAIL', '<email>'), setEnv(probes.platform, 'TOOLSHOP_PASSWORD', '<password>')],
    'npm run auth   (you run this, not Copilot; any Toolshop customer account works, e.g. one you register on the site)',
  ];
  if (!probes.exists(path)) {
    return {
      status: 'warn',
      label: 'No saved login for signed-in pages (playwright-auth)',
      detail: 'Only cases behind sign-in need it; until then every playwright-auth call fails with "Error reading storage state".',
      fix: howTo,
    };
  }
  let seconds;
  try {
    seconds = tokenExpiry(JSON.parse(probes.read(path)), probes.now());
  } catch {
    return { status: 'warn', label: `Saved login ${state} can't be read`, fix: howTo };
  }
  const saved = `saved ${ago(probes.now() - probes.mtime(path))}`;
  if (seconds !== undefined && seconds <= 0) return { status: 'warn', label: `Saved login has expired (${saved})`, fix: howTo };
  return { status: 'ok', label: `Saved login for signed-in pages (${saved})` };
}

/** @returns {Promise<Result>} */
export async function checkToolshop(probes, offline) {
  if (offline) return { status: 'info', label: 'Toolshop not checked (--offline)' };
  const site = probes.env.TOOLSHOP_URL || 'https://practicesoftwaretesting.com';
  const api = probes.env.TOOLSHOP_API_URL || 'https://api.practicesoftwaretesting.com';
  const [siteStatus, apiStatus] = await Promise.all([probes.fetchStatus(site), probes.fetchStatus(`${api.replace(/\/$/, '')}/products?page=1`)]);
  const fine = (status) => typeof status === 'number' && status < 400;
  if (fine(siteStatus) && fine(apiStatus)) return { status: 'ok', label: `Toolshop answers (${site})` };
  return {
    status: 'warn',
    label: 'Toolshop does not answer',
    detail: `${site} → ${siteStatus}, ${api} → ${apiStatus}. The automated tests run against it; the design flow doesn't need it.`,
    fix: ['Check the network or proxy; another environment: TOOLSHOP_URL and TOOLSHOP_API_URL'],
  };
}

// ---------------------------------------------------------------------------------------------- report

/**
 * Runs every check, those that need nothing else in parallel.
 * @returns {Promise<Array<{ title: string, results: Result[] }>>}
 */
export async function runChecks(probes, { offline = false } = {}) {
  const node = checkNode(probes);
  const install = checkRootInstall(probes);
  const jira = checkMcpServer(probes, 'jira', 'Jira Cloud');
  const tms = checkMcpServer(probes, 'tms', 'Qase');
  const ui = checkUiInstall(probes);
  const [copilot, java, maven, browser, mcp, toolshop] = await Promise.all([
    checkCopilot(probes),
    checkJava(probes),
    checkMaven(probes),
    checkUiBrowser(probes, ui.status === 'ok'),
    checkPlaywrightMcp(probes, offline),
    checkToolshop(probes, offline),
  ]);
  return [
    { title: 'Design flow: Copilot with Jira Cloud and Qase', results: [node, install, jira, tms, copilot] },
    { title: `UI tests (${UI_DIR})`, results: [ui, browser, mcp, checkSavedLogin(probes)] },
    { title: `API tests (${API_DIR})`, results: [java, maven] },
    { title: 'The app under test', results: [toolshop] },
  ];
}

const MARK = { ok: '✔', warn: '!', fail: '✘', info: '·' };

/** The report as text, and the exit code: 1 when anything blocks the design flow. */
export function report(sections) {
  const lines = [];
  for (const { title, results } of sections) {
    lines.push('', title);
    for (const { status, label, detail, fix } of results) {
      lines.push(`  ${MARK[status]} ${label}`);
      if (detail) lines.push(`      ${detail}`);
      for (const step of fix ?? []) lines.push(`      → ${step}`);
    }
  }
  const all = sections.flatMap((section) => section.results);
  const failed = all.filter((result) => result.status === 'fail').length;
  const warned = all.filter((result) => result.status === 'warn').length;
  lines.push('');
  if (failed) lines.push(`✘ The design flow can't run yet: fix the ${failed} item${failed > 1 ? 's' : ''} marked ✘, then run npm run doctor again.`);
  else if (warned) lines.push(`✔ Ready for the design flow. ${warned} thing${warned > 1 ? 's' : ''} marked ! only matter${warned > 1 ? '' : 's'} for the parts named above.`);
  else lines.push('✔ Everything is set up.');
  return { text: lines.join('\n'), exitCode: failed ? 1 : 0 };
}

async function main() {
  const offline = process.argv.includes('--offline');
  console.log(`Checking the setup in ${REPO_ROOT}${offline ? ' (offline)' : ''}…`);
  const { text, exitCode } = report(await runChecks(realProbes(), { offline }));
  console.log(text);
  process.exitCode = exitCode;
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  main().catch((e) => {
    console.error(`npm run doctor itself failed: ${e?.stack ?? e}`);
    process.exitCode = 1;
  });
}
