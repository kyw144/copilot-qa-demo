// postToolUse hook: after a file edit, validate every test-design/<KEY>/test-cases.yaml the tool
// touched and hand errors and warnings back to the agent as additionalContext, so it fixes them in the
// same turn. Warnings matter too: the cap of one case per acceptance criterion is a warning.
// It never blocks anything: on any problem it prints {} and logs to stderr.
// Contract: https://docs.github.com/en/copilot/reference/hooks-reference

import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { REPO_ROOT, validateFile } from '../../../scripts/lib/test-case-file.ts';

/** The whole file name: test-cases.yaml.bak or test-cases.yaml-old is not a test-case file. */
const TEST_CASE_FILE = /test-design[\\/]+[A-Z][A-Z0-9]+-\d+[\\/]+test-cases\.ya?ml(?![\w.-])/gi;

/** Argument keys that name the edited file. File content (new_str, file_text, …) is never scanned. */
const PATH_KEYS = new Set(['path', 'paths', 'file', 'files', 'file_path', 'filepath', 'filename', 'target', 'uri']);
/** File headers of a patch: "*** Update File: x", "*** Add File: x", "+++ b/x". */
const PATCH_HEADER = /^(?:\*\*\* (?:Add|Update|Delete) File:|\*\*\* Move to:|\+\+\+ (?:b\/)?)\s*(.+)$/gm;

/** The file names an edit tool call targets, whatever the tool calls its arguments. */
function targetsOf(value: unknown, out: string[] = [], key = ''): string[] {
  if (typeof value === 'string') {
    if (PATH_KEYS.has(key.toLowerCase())) out.push(value);
    for (const match of value.matchAll(PATCH_HEADER)) out.push(match[1]!.trim());
  } else if (Array.isArray(value)) {
    value.forEach((v) => targetsOf(v, out, key));
  } else if (value && typeof value === 'object') {
    for (const [k, v] of Object.entries(value)) targetsOf(v, out, k);
  }
  return out;
}

function main(): string {
  const raw = readFileSync(0, 'utf8');
  if (!raw.trim()) return '{}';
  const event = JSON.parse(raw) as { toolArgs?: unknown; tool_input?: unknown };
  let args = event.toolArgs ?? event.tool_input;
  if (typeof args === 'string') {
    try {
      args = JSON.parse(args);
    } catch {
      /* plain string arguments are scanned as they are */
    }
  }

  const relativePaths = new Set<string>();
  for (const s of typeof args === 'string' ? [...targetsOf(args), args.trim()] : targetsOf(args)) {
    for (const match of s.matchAll(TEST_CASE_FILE)) relativePaths.add(match[0].replaceAll('\\', '/').replace(/\/+/g, '/'));
  }
  // A deleted or not-yet-written file has nothing to validate.
  const existing = [...relativePaths].filter((p) => existsSync(resolve(REPO_ROOT, p)));
  if (existing.length === 0) return '{}';

  const results = existing.map((p) => validateFile(resolve(REPO_ROOT, p)));
  const flagged = results.filter((r) => r.errors.length > 0 || r.warnings.length > 0);
  if (flagged.length === 0) return '{}';

  const report = flagged
    .map((r) => [
      ...(r.errors.length > 0 ? [`${r.file} has ${r.errors.length} validation error(s):`, ...r.errors.map((e) => `- ${e}`)] : []),
      ...(r.warnings.length > 0 ? [`${r.file} has ${r.warnings.length} warning(s):`, ...r.warnings.map((w) => `- ${w}`)] : []),
    ].join('\n'))
    .join('\n\n');
  const ask = flagged.some((r) => r.errors.length > 0)
    ? 'Fix the errors before you continue, and the warnings too or say in your summary why not.'
    : 'Fix the warnings, or say in your summary why not.';
  return JSON.stringify({ additionalContext: `Automatic check after your edit (same as npm run validate):\n${report}\n${ask}` });
}

let output = '{}';
try {
  output = main();
} catch (e) {
  process.stderr.write(`validate-after-edit hook: ${(e as Error).message}\n`);
}
process.stdout.write(output);
