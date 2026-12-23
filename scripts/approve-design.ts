// npm run design:approve -- SCRUM-12 [--by "Your Name"]
//
// A person approves the test design of a ticket: the file gets `status: reviewed`, the name, and an
// approval stamp with a hash of the content. The validator refuses a reviewed or published file whose
// content doesn't match its stamp, so this command is the only way to approve, and an edit after it
// takes the approval away. See scripts/lib/approval.ts for what the hash covers and what it can't prove.
//
// Copilot doesn't run this: a guard hook denies the command, and the script itself refuses inside a
// pipeline step and inside a Copilot CLI session. Outside the CLI (VS Code) the hook is the only stop.
import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import { relative } from 'node:path';
import { parse as parseYaml } from 'yaml';
import { approvalProblem, stampApproval, type ApprovableDocument } from './lib/approval.ts';
import { designFile, reviewTable } from './lib/design-review.ts';
import { REPO_ROOT, validateDocument } from './lib/test-case-file.ts';

function fail(message: string): never {
  console.error(message);
  process.exit(1);
}

function gitUserName(): string {
  try {
    return execFileSync('git', ['config', 'user.name'], { cwd: REPO_ROOT, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim();
  } catch {
    return '';
  }
}

if (process.env.QA_FLOW_STAGE) fail('Approving is done by a person, not inside a pipeline step.');
// The Copilot CLI sets this for every command it starts (seen with 1.0.119). The guard hook is the first
// line, but the CLI loads a folder's hooks only when the folder is trusted, so the script checks too.
if (process.env.COPILOT_AGENT_SESSION_ID) {
  fail('Approving is done by a person in their own terminal, not by a command a Copilot session starts.');
}

const args = process.argv.slice(2);
const byAt = args.indexOf('--by');
const byArg = byAt >= 0 ? args[byAt + 1] : undefined;
const key = args.find((a, i) => !a.startsWith('--') && (byAt < 0 || i !== byAt + 1)) ?? '';
if (!key || (byAt >= 0 && !byArg)) fail('Usage: npm run design:approve -- <JIRA-KEY> [--by "Your Name"]');

let file: string;
try {
  file = designFile(key);
} catch (e) {
  fail((e as Error).message);
}
const shown = relative(REPO_ROOT, file).replaceAll('\\', '/');

let text: string;
try {
  text = readFileSync(file, 'utf8');
} catch {
  fail(`No test cases to approve: ${shown} doesn't exist.`);
}

let doc: ApprovableDocument;
try {
  doc = parseYaml(text) as ApprovableDocument;
} catch (e) {
  fail(`${shown}: cannot parse YAML: ${(e as Error).message}`);
}

if (doc?.status === 'published') {
  fail(`${shown} is published. To change it, set status back to draft, edit, and approve the new content.`);
}
if (doc?.status === 'reviewed' && !approvalProblem(doc)) {
  console.log(`${shown} is already approved by ${doc.reviewed_by} (${doc.approval!.at}), and unchanged since. Nothing to do.`);
  process.exit(0);
}

// What is approved has to be a valid design. Checked as a draft, so a stale stamp isn't the complaint.
const check = validateDocument({ ...doc, status: 'draft' }, shown);
if (check.errors.length > 0) {
  for (const error of check.errors) console.error(`error:   ${error}`);
  fail(`\n${shown} has ${check.errors.length} error(s). Nothing was approved.`);
}

const by = (byArg ?? gitUserName()).trim();
if (!by) fail('Whose approval is this? Pass --by "Your Name" (or set git config user.name).');

writeFileSync(file, stampApproval(text, by), 'utf8');

console.log(reviewTable({ ...doc, status: 'reviewed' }));
for (const warning of check.warnings) console.log(`warning: ${warning}`);
console.log(`\nApproved by ${by}: ${shown} is now \`reviewed\`. Any later change to its content takes the approval away.`);
console.log(`To publish: \`npm run design:publish -- ${doc.ticket}\` shows the plan and \`--write\` carries it out. Or ask in the chat: "Publish ${doc.ticket}."`);
