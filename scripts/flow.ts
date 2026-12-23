// npm run flow -- <KEY>                 design → review → (one fix round) → stop for the human
// npm run flow -- <KEY> --from review   review a design that is already there
// npm run flow -- <KEY> --dry-run       print each stage's Copilot command and permissions, run nothing
//
// Options: --model <id>   the model for every stage (or QA_FLOW_MODEL), e.g. a model you host yourself
//          --runs-dir <d> where transcripts and usage files go (default: a new folder in the temp directory,
//                         outside the repository, so a later run can't read an earlier run's answers)
//          --timeout <m>  minutes one stage may take before it is stopped (default 90)
//          --max-ai-credits <n>  what one stage may spend on a Copilot model before the CLI stops it
//                         (the CLI's own option; its minimum is 30)
// Exit code: 0 = done, go on; 2 = a human has to decide; 1 = something broke.
//
// Approving and publishing come after it and are commands of their own:
//   npm run design:approve -- <KEY>     npm run design:publish -- <KEY> [--write]

import { spawn } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import {
  INSIDE_FLOW_ENV, STAGES, checkKey, copilotArgs, exitCodeOf, runFlow, sessionFiles, summary,
  type FlowDeps, type Stage, type StageRun,
} from './lib/flow.ts';
import { REPO_ROOT } from './lib/test-case-file.ts';

if (process.env[INSIDE_FLOW_ENV]) {
  console.error(`npm run flow can't start from inside one of its own stages (${process.env[INSIDE_FLOW_ENV]}).`);
  process.exit(1);
}

const argv = process.argv.slice(2);
const flag = (name: string) => argv.includes(name);
if (flag('--publish')) {
  console.error('Publishing is a command of its own now: npm run design:publish -- <KEY>   (the plan; add --write to publish)');
  process.exit(1);
}
function option(name: string): string | undefined {
  const i = argv.indexOf(name);
  return i >= 0 ? argv[i + 1] : undefined;
}
const valueFlags = ['--model', '--runs-dir', '--timeout', '--from', '--max-ai-credits'];
const positional = argv.filter((a, i) => !a.startsWith('--') && !valueFlags.includes(argv[i - 1] ?? ''));

let key: string;
try {
  if (positional.length !== 1) throw new Error('Give one Jira key: npm run flow -- SCRUM-12');
  key = checkKey(positional[0]!);
} catch (e) {
  console.error((e as Error).message);
  process.exit(1);
}

const model = option('--model') ?? process.env.QA_FLOW_MODEL;
const from = option('--from');
if (from !== undefined && from !== 'design' && from !== 'review') {
  console.error('--from takes "design" or "review".');
  process.exit(1);
}
const timeoutMinutes = Number(option('--timeout') ?? 90);
const maxAiCredits = option('--max-ai-credits') === undefined ? undefined : Number(option('--max-ai-credits'));
if (maxAiCredits !== undefined && !(maxAiCredits >= 30)) {
  console.error('--max-ai-credits takes a number of AI credits, 30 or more.');
  process.exit(1);
}
const stamp = new Date().toISOString().slice(0, 19).replaceAll(':', '-');
const runDir = resolve(option('--runs-dir') ?? join(tmpdir(), 'copilot-qa-flow'), `${key}-${stamp}`);

/** cmd.exe starts the CLI on Windows, so arguments are quoted here. Only the fixed prompts, rules and paths pass through. */
function windowsQuote(arg: string): string {
  if (/["%\r\n]/.test(arg)) throw new Error(`This argument can't be passed through cmd.exe: ${arg}`);
  return /^[\w\-./:=\\]+$/.test(arg) ? arg : `"${arg}"`;
}

function commandLine(stage: Stage, label: string): { args: string[]; display: string } {
  const args = copilotArgs(stage, key, sessionFiles(runDir, label), model, maxAiCredits);
  return { args, display: `copilot ${args.map((a) => (/^[\w\-./:=\\]+$/.test(a) ? a : `"${a}"`)).join(' ')}` };
}

const minutes = (ms: number) => `${Math.floor(ms / 60000)} min ${Math.round((ms % 60000) / 1000)} s`;

function runStage(stage: Stage, _key: string, label: string): Promise<StageRun> {
  const { args } = commandLine(stage, label);
  mkdirSync(runDir, { recursive: true });
  const started = Date.now();
  console.log(`\n▶ ${label}: ${stage.prompt(key)}`);
  return new Promise((resolveRun) => {
    const windows = process.platform === 'win32';
    const options = { cwd: REPO_ROOT, env: { ...process.env, ...stage.env, [INSIDE_FLOW_ENV]: stage.name }, stdio: ['ignore', 'pipe', 'inherit'] as ['ignore', 'pipe', 'inherit'] };
    const child = windows
      ? spawn(['copilot', ...args.map(windowsQuote)].join(' '), { ...options, shell: true })
      : spawn('copilot', args, options);
    let answer = '';
    child.stdout.setEncoding('utf8').on('data', (chunk: string) => (answer += chunk));
    const timer = setTimeout(() => {
      console.error(`  ${label} is still running after ${timeoutMinutes} minutes: stopping it.`);
      child.kill();
    }, timeoutMinutes * 60_000);
    const done = (exitCode: number) => {
      clearTimeout(timer);
      console.log(`  ${label} ended after ${minutes(Date.now() - started)} with exit code ${exitCode}. Transcript: ${join(runDir, `${label}.md`)}`);
      resolveRun({ exitCode, answer });
    };
    child.on('error', (error) => {
      console.error(`  Could not start the Copilot CLI: ${error.message}`);
      done(127);
    });
    child.on('close', (code) => done(code ?? 1));
  });
}

if (flag('--dry-run')) {
  for (const stage of [STAGES.design, STAGES.review, STAGES.fix]) {
    console.log(`\n${stage.name}${stage.name === 'fix' ? ' (only when the review has blocking findings; a second review follows)' : ''}`);
    console.log(`  may:      ${stage.allow.join(', ')}`);
    if (stage.deny.length > 0) console.log(`  may not:  ${stage.deny.join(', ')}`);
    for (const [name, value] of Object.entries(stage.env)) console.log(`  env:      ${name}=${value}`);
    console.log(`  ${commandLine(stage, stage.name).display}`);
  }
  process.exit(0);
}

const deps: FlowDeps = { runStage, root: REPO_ROOT, log: (line) => console.log(`  ${line}`) };
const outcome = await runFlow(key, deps, { from: from as 'design' | 'review' | undefined });
console.log(`\n${summary(key, outcome, REPO_ROOT)}`);
console.log(`\nTranscripts and usage of this run: ${runDir}`);
process.exitCode = exitCodeOf(outcome);
