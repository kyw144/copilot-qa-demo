// Show or restore the Atlassian and Qase MCP entries in .mcp.json.
// The agents and skills only know the server names "jira" and "tms", so nothing else changes.
//
//   npm run mcp                          show what .mcp.json points to
//   npm run mcp -- tms=qase              use a real (free) Qase account — needs QASE_API_TOKEN
//   npm run mcp -- jira=atlassian        use Atlassian's Rovo MCP server — sign in via OAuth on first use
//
// Restart the Copilot session (or MCP: List Servers → Restart in VS Code) after restoring the config.

import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { REPO_ROOT } from '../mcp-servers/shared/state.ts';

type ServerConfig = Record<string, unknown>;
type Catalog = Record<string, Record<string, ServerConfig>>;

const MCP_FILE = join(REPO_ROOT, '.mcp.json');
const catalog = JSON.parse(readFileSync(join(REPO_ROOT, 'config', 'mcp-servers.json'), 'utf8')) as Catalog;
const mcp = JSON.parse(readFileSync(MCP_FILE, 'utf8')) as { mcpServers: Record<string, ServerConfig> };

const current = (server: string): string => {
  const config = JSON.stringify(mcp.mcpServers[server]);
  return Object.entries(catalog[server] ?? {}).find(([, c]) => JSON.stringify(c) === config)?.[0] ?? 'custom';
};

const requests = process.argv.slice(2).map((arg) => arg.split('='));
let changed = false;
for (const [server, variant] of requests) {
  const options = server ? catalog[server] : undefined;
  if (!server || !variant || !options) {
    console.error(`Unknown argument '${[server, variant].filter(Boolean).join('=')}'. Use jira=<${Object.keys(catalog.jira ?? {}).join('|')}> or tms=<${Object.keys(catalog.tms ?? {}).join('|')}>.`);
    process.exit(1);
  }
  const config = options[variant];
  if (!config) {
    console.error(`No '${variant}' configuration for ${server}. Options: ${Object.keys(options).join(', ')}.`);
    process.exit(1);
  }
  mcp.mcpServers[server] = config;
  changed = true;
}

// Pretty JSON, but with arrays of plain values kept on one line, as the file is written by hand.
const format = (value: unknown): string =>
  JSON.stringify(value, null, 2).replace(/\[\s+([^[\]{}]*?)\s+\]/g, (_, inner: string) => `[${inner.split(/,\s+/).join(', ')}]`);

if (changed) writeFileSync(MCP_FILE, format(mcp) + '\n', 'utf8');

for (const server of Object.keys(catalog)) console.log(`${server.padEnd(5)} → ${current(server)}`);

if (current('tms') === 'qase' && !process.env.QASE_API_TOKEN) {
  console.log('\nQASE_API_TOKEN is not set. Create a token at https://app.qase.io/user/api/token and set it in the environment Copilot is started from, e.g.:');
  console.log('  PowerShell: $env:QASE_API_TOKEN = "<token>"   (or [Environment]::SetEnvironmentVariable for a permanent user variable)');
}
if (changed) console.log('\nRestart the Copilot session so it reloads the MCP servers.');
