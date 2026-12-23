// preToolUse hook: Jira and the test management system are shared with the whole team, so every tool
// of those two MCP servers that isn't on a read-only list asks the human first. It doesn't matter who
// makes the call: a custom agent, a skill in a plain chat, or a subagent. A tool the list doesn't
// know asks too, so a server with more tools than the mock (the real Qase server has about 42) can't
// write through one nobody thought of.
//
// The lists are in config/shared-systems.json, keyed by the server's name in .mcp.json:
//   readOnlyTools    tool names that only read, without the server prefix
//   bareToolPattern  recognises the server's tools when the client sends the name without a prefix
// This script has no switch that lets a write through without the question. The Copilot CLI runs it
// only for a folder it trusts: in an untrusted folder no hook of this repository runs, and the CLI says
// so in one warning line when the session starts. Where nobody can answer (copilot -p), a write is
// refused; publishing is done by `npm run design:publish`, which a person starts or confirms.
//
// It runs before every tool call and decides here, because a matcher that misses a tool name would
// let the call through without a trace. A preToolUse hook that crashes denies the call, so this
// script imports only node: builtins and always exits 0. When the config can't be read it asks for
// every tool that looks like Jira or the TMS, reads included: an error makes it stricter, not looser.
// Known limit: a hook that times out doesn't deny; the call goes through the session's own approvals.
// Contract: https://docs.github.com/en/copilot/reference/hooks-reference

import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

interface SharedSystem {
  label: string;
  readOnlyTools: string[];
  bareToolPattern?: string;
  confirm?: string;
}

const DEFAULT_CONFIG = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..', '..', 'config', 'shared-systems.json');
/** Used only when the config is unreadable: anything that could be a Jira or TMS tool. */
const FALLBACK_PATTERN = /jira|confluence|atlassian|compass|tms|qase|qql/i;

/** The config, or undefined when the file is missing or isn't the expected shape. */
function loadConfig(path: string): Record<string, SharedSystem> | undefined {
  try {
    const parsed = JSON.parse(readFileSync(path, 'utf8')) as Record<string, SharedSystem>;
    const systems = Object.values(parsed);
    const ok = systems.length > 0 && systems.every((s) => s && typeof s.label === 'string' && Array.isArray(s.readOnlyTools));
    return ok ? parsed : undefined;
  } catch {
    return undefined;
  }
}

/**
 * Which shared system a tool belongs to, and its name without the server prefix. Clients spell MCP
 * tools differently: tms-qase_list (Copilot CLI), tms/qase_list, mcp__tms__qase_list, or just qase_list.
 */
function classify(toolName: string, config: Record<string, SharedSystem>): { server: string; bare: string } | undefined {
  const name = toolName.trim().replace(/^mcp_+/i, '');
  for (const server of Object.keys(config)) {
    if (name.toLowerCase().startsWith(server.toLowerCase())) {
      const rest = name.slice(server.length);
      const bare = rest.replace(/^[-_/.:]+/, '');
      if (bare && bare !== rest) return { server, bare };
    }
  }
  for (const [server, system] of Object.entries(config)) {
    if (!system.bareToolPattern) continue;
    try {
      if (new RegExp(system.bareToolPattern, 'i').test(name)) return { server, bare: name };
    } catch {
      /* an invalid pattern recognises nothing; the prefix match above still works */
    }
  }
  return undefined;
}

const ask = (reason: string) => JSON.stringify({ permissionDecision: 'ask', permissionDecisionReason: reason });

function decide(toolName: string, configPath: string): string {
  const config = loadConfig(configPath);
  if (!config) {
    if (!FALLBACK_PATTERN.test(toolName)) return '{}';
    process.stderr.write(`guard-shared-writes hook: cannot read ${configPath}, so every Jira and TMS tool asks.\n`);
    return ask(`${toolName} may reach a system the whole team shares, and the list of read-only tools (config/shared-systems.json) can't be read. Confirm this call.`);
  }

  const hit = classify(toolName, config);
  if (!hit) return '{}';
  const system = config[hit.server]!;
  const readOnly = new Set(system.readOnlyTools.map((t) => t.toLowerCase()));
  if (readOnly.has(hit.bare.toLowerCase())) return '{}';

  return ask(
    `${toolName} can change ${system.label}, which the whole team shares: it isn't on the read-only list in config/shared-systems.json. ` +
      (system.confirm ?? 'Confirm this call.'),
  );
}

let output = '{}';
try {
  const raw = readFileSync(0, 'utf8');
  const event = raw.trim() ? (JSON.parse(raw) as { toolName?: unknown; tool_name?: unknown } | null) : null;
  const toolName = event && typeof event === 'object' ? (event.toolName ?? event.tool_name) : undefined;
  if (typeof toolName === 'string' && toolName.trim()) output = decide(toolName, process.argv[2] ?? DEFAULT_CONFIG);
} catch (e) {
  process.stderr.write(`guard-shared-writes hook: ${(e as Error).message}\n`);
}
process.stdout.write(output);
