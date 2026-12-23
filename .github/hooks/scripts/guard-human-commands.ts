// preToolUse hook: commands of this repository that a person runs or confirms.
//
// Approving a design is the human review step, so Copilot running `npm run design:approve` would be
// Copilot approving its own work. The others change things nobody asked a QA step to change: the
// pipeline starts Copilot sessions of its own, the reset deletes designs and mock state, `npm run mcp`
// switches which Jira and TMS this workspace talks to, and the global install writes to the user's
// own Copilot folder. A shell command that runs one of them is denied, with a reason that tells
// Copilot to hand the command to the user.
//
// Publishing is different: Copilot may start `npm run design:publish -- <KEY> --write`, but it writes
// to the test management system the whole team shares, so the user is asked first. Where nobody can
// answer (copilot -p), a question counts as a no. Without --write the command only prints its plan.
// None of this runs in a folder the CLI doesn't trust: it skips a repository's hooks there and says so
// when the session starts. `npm run design:approve` therefore also refuses by itself inside a CLI session.
//
// Contract: https://docs.github.com/en/copilot/reference/hooks-reference
// It runs before every tool call, and a preToolUse hook that crashes denies the call. So it imports
// only node: builtins, and when anything goes wrong it prints {} (no decision) and exits 0.
// Known gap: it reads the command line, not what the command does. A script that Copilot writes and
// then runs, or a command assembled from pieces, gets past it. It stops the direct route, which is
// the one a model takes when it is trying to be helpful.

import { readFileSync } from 'node:fs';

interface HumanCommand {
  /** npm script name. */
  script: string;
  /** The file behind it, without extension, as a path under scripts/. */
  file: string;
  why: string;
}

const HUMAN_COMMANDS: HumanCommand[] = [
  { script: 'design:approve', file: 'approve-design', why: 'approving a test design is the human review step' },
  { script: 'flow', file: 'flow', why: 'the pipeline starts Copilot sessions of its own' },
  { script: 'demo:reset', file: 'reset-demo', why: 'it deletes test designs and the state of the mock servers' },
  { script: 'mcp', file: 'mcp', why: 'it switches which Jira and test management servers this workspace talks to' },
  { script: 'global:install', file: 'install-global', why: "it writes to the user's own Copilot folder" },
  // In automation/ui-ts: signs in to the app with a person's account and saves a live session.
  { script: 'auth', file: 'auth', why: "it signs in to the app with a person's account and saves that session to a file" },
];

/** Publishing: `npm run design:publish` or its file, with the flag that makes it write. */
const PUBLISH = /\b(?:npm|pnpm|yarn)(?:\.cmd|\.ps1)?\b[^|;&\n]*?\sdesign:publish(?![\w:-])|scripts[\\/]+publish-design(?:\.ts)?(?![\w-])/i;
const WRITE_FLAG = /(?:^|\s)--write(?:$|[\s"'=;|&])/;

/** The approval's own code: computing a stamp with it is approving by another road. */
const APPROVAL_LIB = /scripts[\\/]+lib[\\/]+approval\b/i;

/** Keys that hold a shell command line. A shell tool's description is never read. */
const SHELL_KEYS = new Set(['command', 'cmd', 'script']);

/** A patch, as apply_patch takes it: file content, never a command. */
const isPatch = (text: string) => /^\s*\*\*\* Begin Patch\b/.test(text);

const escapeRegExp = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

function matcherOf(command: HumanCommand): RegExp {
  // npm run <script>, npm run-script <script>, npm.cmd --silent run <script>; also pnpm and yarn.
  const viaPackageManager = `\\b(?:npm|pnpm|yarn)(?:\\.cmd|\\.ps1)?\\b[^|;&\\n]*?\\s${escapeRegExp(command.script)}(?![\\w:-])`;
  // node scripts/<file>.ts, .\scripts\<file>, an import of it.
  const viaFile = `scripts[\\\\/]+${escapeRegExp(command.file)}(?:\\.ts)?(?![\\w-])`;
  return new RegExp(`${viaPackageManager}|${viaFile}`, 'i');
}

const MATCHERS = HUMAN_COMMANDS.map((command) => [command, matcherOf(command)] as const);

function stringsOf(value: unknown): string[] {
  if (typeof value === 'string') return value.trim() ? [value] : [];
  if (Array.isArray(value)) return value.flatMap(stringsOf);
  return [];
}

interface Decision {
  permissionDecision: 'deny' | 'ask';
  permissionDecisionReason: string;
}

const deny = (reason: string): Decision => ({ permissionDecision: 'deny', permissionDecisionReason: reason });

function decide(event: Record<string, unknown>): Decision | undefined {
  let args = event.toolArgs ?? event.tool_input ?? event.toolInput;
  if (typeof args === 'string') {
    try {
      args = JSON.parse(args);
    } catch {
      /* raw text, sorted out below */
    }
  }
  // A custom tool sends raw text instead of JSON. apply_patch sends the patch itself, which is file
  // content and runs nothing; any other raw text is taken for a command line.
  if (typeof args === 'string') args = isPatch(args) ? {} : { command: args };
  if (!args || typeof args !== 'object' || Array.isArray(args)) return undefined;
  const commands = Object.entries(args)
    .filter(([key]) => SHELL_KEYS.has(key.toLowerCase()))
    .flatMap(([, value]) => stringsOf(value))
    .filter((line) => !isPatch(line));

  for (const line of commands) {
    if (APPROVAL_LIB.test(line)) {
      return deny(
        'Approving a test design is the human review step, and its code is not for Copilot to run. ' +
          "Don't approve the design, and don't write `status`, `reviewed_by` or `approval` into the file yourself. " +
          'Tell the user to run `npm run design:approve -- <KEY>` when they have reviewed the cases, then stop.',
      );
    }
    for (const [command, pattern] of MATCHERS) {
      if (!pattern.test(line)) continue;
      const extra =
        command.script === 'design:approve'
          ? " Don't approve the design, and don't write `status`, `reviewed_by` or `approval` into the file yourself."
          : '';
      return deny(
        `\`npm run ${command.script}\` is a command a person runs, not Copilot: ${command.why}.${extra} ` +
          'Tell the user the command so they can run it in a terminal themselves, and carry on with what you can do without it.',
      );
    }
  }
  // Only when nothing above denied the line: a publish that writes asks the user.
  if (commands.some((line) => PUBLISH.test(line) && WRITE_FLAG.test(line))) {
    return {
      permissionDecision: 'ask',
      permissionDecisionReason:
        'This publishes test cases to the test management system, which the whole team shares. ' +
        'Confirm that the plan is what you want written. Read it as the command printed it, without --write, and not as the chat ' +
        'retells it: the table, and the steps that leave the TMS when an existing case is updated or retired.',
    };
  }
  return undefined;
}

let output = '{}';
try {
  const raw = readFileSync(0, 'utf8');
  const event = raw.trim() ? JSON.parse(raw) : {};
  const decision = event && typeof event === 'object' ? decide(event as Record<string, unknown>) : undefined;
  if (decision) output = JSON.stringify(decision);
} catch (e) {
  process.stderr.write(`guard-human-commands hook: ${(e as Error).message}\n`);
}
process.stdout.write(output);
