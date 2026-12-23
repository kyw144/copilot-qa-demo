// A connection from a script to one of the MCP servers this workspace is configured with (.mcp.json).
// Code that has to be exact, such as publishing, then talks to the same Jira and the same TMS through
// the same tools as Copilot does.
//
// Only servers that are started as a command (stdio) can be reached this way. A remote server that
// signs the user in through the browser, such as Atlassian's, belongs to the editor's session; a script
// gets `ServerUnavailable` for it and says what it could not check.

import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js';
import { REPO_ROOT } from './test-case-file.ts';

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- tool results are whatever the server returns
export type ToolCaller = (tool: string, args: Record<string, unknown>) => Promise<any>;

export interface ServerConnection {
  call: ToolCaller;
  close: () => Promise<void>;
}

/** The server is configured, but a script can't use it. The message says why, for the user. */
export class ServerUnavailable extends Error {}

interface ServerConfig {
  type?: string;
  command?: string;
  args?: string[];
  env?: Record<string, string>;
  url?: string;
}

/** Calls tools on a connected client and returns what they return: structured content, else parsed JSON text. */
export function toolCaller(client: Client): ToolCaller {
  return async (tool, args) => {
    const result = await client.callTool({ name: tool, arguments: args });
    const content = (result.content ?? []) as Array<{ type: string; text?: string }>;
    const text = content.find((part) => part.type === 'text')?.text ?? '';
    if (result.isError) throw new Error(`${tool}: ${text || 'the server reported an error'}`);
    if (result.structuredContent !== undefined) return result.structuredContent;
    try {
      return JSON.parse(text);
    } catch {
      return text;
    }
  };
}

export function serverConfig(name: string, root = REPO_ROOT): ServerConfig {
  const file = join(root, '.mcp.json');
  let servers: Record<string, ServerConfig>;
  try {
    servers = (JSON.parse(readFileSync(file, 'utf8')) as { mcpServers?: Record<string, ServerConfig> }).mcpServers ?? {};
  } catch (e) {
    throw new ServerUnavailable(`.mcp.json can't be read: ${(e as Error).message}`);
  }
  const config = servers[name];
  if (!config) throw new ServerUnavailable(`.mcp.json has no server named "${name}".`);
  return config;
}

/** Starts the server named `name` in .mcp.json and connects to it. Close the connection when done. */
export async function connectServer(name: string, root = REPO_ROOT): Promise<ServerConnection> {
  const config = serverConfig(name, root);
  if ((config.type ?? 'stdio') !== 'stdio' || !config.command) {
    throw new ServerUnavailable(
      `the "${name}" server (${config.url ?? config.type}) is a remote server with its own sign-in, which a script can't use`,
    );
  }

  const env: Record<string, string> = {};
  for (const [key, value] of Object.entries(process.env)) if (typeof value === 'string') env[key] = value;
  for (const [key, value] of Object.entries(config.env ?? {})) {
    // "${QASE_API_TOKEN}" in the file means: take it from the environment the script was started in.
    const expanded = value.replace(/\$\{(\w+)\}/g, (_, variable: string) => process.env[variable] ?? '');
    if (!expanded) throw new ServerUnavailable(`the "${name}" server needs ${key} in the environment`);
    env[key] = expanded;
  }

  const client = new Client({ name: 'copilot-qa-demo-scripts', version: '0.1.0' });
  try {
    await client.connect(new StdioClientTransport({ command: config.command, args: config.args ?? [], env, cwd: root, stderr: 'ignore' }));
  } catch (e) {
    throw new ServerUnavailable(`the "${name}" server didn't start (${config.command} ${(config.args ?? []).join(' ')}): ${(e as Error).message}`);
  }
  return { call: toolCaller(client), close: () => client.close() };
}
