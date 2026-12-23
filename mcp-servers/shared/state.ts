// Small helpers shared by the mock MCP servers.
// Paths are resolved from this file's location, never from the working directory:
// MCP clients (VS Code, Copilot CLI, JetBrains) choose the working directory themselves.

import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

export const REPO_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..');

/** Where the mocks keep what agents changed during a demo. `npm run demo:reset` deletes it. */
export function stateDir(): string {
  const fromEnv = process.env.DEMO_STATE_DIR;
  return fromEnv ? resolve(fromEnv) : join(REPO_ROOT, '.demo-state');
}

export function readJsonFile<T>(path: string, fallback: () => T): T {
  if (!existsSync(path)) return fallback();
  return JSON.parse(readFileSync(path, 'utf8')) as T;
}

export function writeJsonFileAtomic(path: string, value: unknown): void {
  mkdirSync(dirname(path), { recursive: true });
  const text = JSON.stringify(value, null, 2) + '\n';
  const tmp = `${path}.${process.pid}.tmp`;
  writeFileSync(tmp, text, 'utf8');
  try {
    renameSync(tmp, path);
  } catch {
    // Windows refuses the rename while another process holds the file open; fall back to a plain write.
    writeFileSync(path, text, 'utf8');
    try {
      renameSync(tmp, `${tmp}.done`);
    } catch {
      /* best effort clean-up only */
    }
  }
}

/** stdout is the MCP protocol channel, so diagnostics must go to stderr. */
export function log(server: string, message: string): void {
  process.stderr.write(`[${server}] ${message}\n`);
}

/** Wraps a value as an MCP tool result: pretty JSON text plus structured content. */
export function jsonResult(value: unknown) {
  return {
    content: [{ type: 'text' as const, text: JSON.stringify(value, null, 2) }],
  };
}

export function errorResult(message: string) {
  return {
    isError: true,
    content: [{ type: 'text' as const, text: message }],
  };
}
