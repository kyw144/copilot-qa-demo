// preToolUse hook: keeps the agents out of this demo's own machinery. docs/ holds the documentation
// about the demo and a recorded run, mock-data/ the raw tickets and the TMS seed, mcp-servers/ and
// tests/ the mocks, their tests and what a good design should contain. Requirements must come
// through the jira tools, so any tool call that reaches into these is denied. So is a content search
// of the whole repository, which would read them too. The reason tells the agent to carry on.
// Set QA_DEMO_ALLOW_INTERNALS=1 to switch it off, e.g. to ask Copilot about the demo itself.
// Contract: https://docs.github.com/en/copilot/reference/hooks-reference
// It runs before every tool call, and a preToolUse hook that crashes denies the call. So it imports
// only node: builtins, and when anything goes wrong it prints {} (no decision) and exits 0.
// Known gap: it checks paths, not what a command does. A shell command that searches recursively
// without naming a folder (Select-String -Recurse, git grep, git log -p) can still reach them.

import { readFileSync } from 'node:fs';
import { dirname, isAbsolute, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const REPO_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..', '..');

/** Top-level entries of the repository that the agents must not touch, spelled as on disk. */
const PROTECTED = ['docs', 'tests', 'mock-data', 'mcp-servers'];
const PROTECTED_BY_LOWER = new Map(PROTECTED.map((name) => [name.toLowerCase(), name]));

/** Argument keys that name a file or folder, in lower case. Prose such as file_text is never read. */
const PATH_KEYS = new Set([
  'path', 'paths', 'file', 'files', 'file_path', 'filepath', 'filename', 'dir', 'directory',
  'cwd', 'glob', 'globs', 'include', 'includepattern', 'target', 'uri', 'url',
]);
/** Keys that limit where a content search looks. Without any, it searches the working directory. */
const SCOPE_KEYS = new Set(['path', 'paths', 'dir', 'directory', 'include', 'includepattern', 'file', 'files', 'file_path', 'filepath']);
/** Keys that hold a shell command line. A shell tool's description is never read. */
const SHELL_KEYS = new Set(['command', 'cmd', 'script']);

/** A patch, as apply_patch takes it. Its header lines name the files; everything else is file content. */
const PATCH_START = /^\s*\*\*\* Begin Patch\b/;
const PATCH_HEADER = /^(?:\*\*\* (?:Add|Update|Delete) File:|\*\*\* Move to:)[ \t]*(.+)$/gm;
const isPatch = (text: string) => PATCH_START.test(text);
const patchTargets = (text: string) => [...text.matchAll(PATCH_HEADER)].map((match) => match[1]!.trim());

const CONTENT_SEARCH = /grep|ripgrep|text_?search|findtextinfiles/i;
const NAME_SEARCH = /glob|file_?search/i;
const GLOB_CHARS = /[*?[{]/;

const escaped = PROTECTED.map((name) => name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|');
/** A protected name as a whole path segment anywhere in a command line: .\docs\x, HEAD:docs/x, "tests". */
const SHELL_SEGMENT = new RegExp(
  `(?:^|[\\s"'\`=:,;|&<>()\\[\\]{}\\\\/])(${escaped})(?=$|[\\s"'\`,;|&<>()\\[\\]{}*?\\\\/])`,
  'i',
);

const protectedReason = (name: string) =>
  `${name}${name.includes('.') ? '' : '/'} is off limits in this workspace. It belongs to the demo's own machinery ` +
  `(documentation, mock data, tests), not to the requirements, and you don't need it. ` +
  `Tickets come through the jira tools, and how to work is in the skills and instructions. Carry on with your task without it.`;

const ROOT_SEARCH_REASON =
  `A content search of the whole repository would also read docs/, tests/, mock-data/ and mcp-servers/, ` +
  `which are off limits in this workspace. Search a specific folder instead, such as .github/ or test-design/, ` +
  `and carry on with your task.`;

function stringsOf(value: unknown): string[] {
  if (typeof value === 'string') return value.trim() ? [value.trim()] : [];
  if (Array.isArray(value)) return value.flatMap(stringsOf);
  return [];
}

function absolutePath(value: string, base: string): string {
  return resolve(base, value.startsWith('file://') ? fileURLToPath(value) : value);
}

/** The path relative to the repository root, with / separators, or undefined when it lies outside. */
function repoRelative(value: string, base: string): string | undefined {
  const rel = relative(REPO_ROOT, absolutePath(value, base));
  if (rel.startsWith('..') || isAbsolute(rel)) return undefined;
  return rel.replaceAll('\\', '/');
}

/** The protected entry a repo-relative path starts with, if any. Handles {a,b} alternatives in globs. */
function protectedEntry(rel: string): string | undefined {
  const first = rel.split('/')[0] ?? '';
  const alternatives = /^\{.*\}$/.test(first) ? first.slice(1, -1).split(',') : [first];
  for (const alternative of alternatives) {
    const hit = PROTECTED_BY_LOWER.get(alternative.trim().toLowerCase());
    if (hit) return hit;
  }
  return undefined;
}

/** True when a search scope is the repository root, a folder above it, or a glob over the top level. */
function reachesRoot(value: string, base: string): boolean {
  const scope = absolutePath(value, base);
  const down = relative(scope, REPO_ROOT);
  if (!down.startsWith('..') && !isAbsolute(down)) return true;
  const rel = repoRelative(value, base);
  return rel !== undefined && GLOB_CHARS.test(rel.split('/')[0] ?? '');
}

function shellHit(command: string): string | undefined {
  const name = SHELL_SEGMENT.exec(command)?.[1];
  return name ? PROTECTED_BY_LOWER.get(name.toLowerCase()) : undefined;
}

function decide(event: Record<string, unknown>): string | undefined {
  const toolName = String(event.toolName ?? event.tool_name ?? '');
  let args = event.toolArgs ?? event.tool_input ?? event.toolInput;
  if (typeof args === 'string') {
    try {
      args = JSON.parse(args);
    } catch {
      /* raw text, sorted out below */
    }
  }
  // A custom tool sends raw text instead of JSON. apply_patch sends the patch itself: only its header
  // lines are paths, and the rest is the file's content, where words like "tests" and "docs" are prose.
  // Any other raw text is taken for a command line.
  if (typeof args === 'string') args = isPatch(args) ? { patch: args } : { command: args };
  if (!args || typeof args !== 'object' || Array.isArray(args)) return undefined;
  const base = typeof event.cwd === 'string' && event.cwd ? event.cwd : process.cwd();
  const entries = Object.entries(args).map(([key, value]) => [key.toLowerCase(), value] as const);
  const contentSearch = CONTENT_SEARCH.test(toolName);
  const nameSearch = !contentSearch && NAME_SEARCH.test(toolName);

  for (const [key, value] of entries) {
    // A patch under any key ("input", "patch", or the raw text above): the files its headers name.
    for (const text of stringsOf(value).filter(isPatch)) {
      for (const target of patchTargets(text)) {
        const rel = repoRelative(target, base);
        const hit = rel ? protectedEntry(rel) : undefined;
        if (hit) return protectedReason(hit);
      }
    }
    if (PATH_KEYS.has(key) || (nameSearch && key === 'pattern')) {
      for (const path of stringsOf(value)) {
        const rel = repoRelative(path, base);
        const hit = rel ? protectedEntry(rel) : undefined;
        if (hit) return protectedReason(hit);
      }
    }
    if (SHELL_KEYS.has(key)) {
      for (const command of stringsOf(value).filter((text) => !isPatch(text))) {
        const hit = shellHit(command);
        if (hit) return protectedReason(hit);
      }
    }
  }

  if (contentSearch) {
    const scopes = entries.filter(([key]) => SCOPE_KEYS.has(key)).flatMap(([, value]) => stringsOf(value));
    const wholeRepo = scopes.length === 0 ? reachesRoot('.', base) : scopes.some((scope) => reachesRoot(scope, base));
    if (wholeRepo) return ROOT_SEARCH_REASON;
  }
  return undefined;
}

let output = '{}';
try {
  if (process.env.QA_DEMO_ALLOW_INTERNALS !== '1') {
    const raw = readFileSync(0, 'utf8');
    const event = raw.trim() ? JSON.parse(raw) : {};
    const reason = event && typeof event === 'object' ? decide(event as Record<string, unknown>) : undefined;
    if (reason) output = JSON.stringify({ permissionDecision: 'deny', permissionDecisionReason: reason });
  }
} catch (e) {
  process.stderr.write(`guard-demo-internals hook: ${(e as Error).message}\n`);
}
process.stdout.write(output);
