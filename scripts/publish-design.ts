// npm run design:publish -- SCRUM-12            the plan: what would be created, updated and retired. Reads only.
// npm run design:publish -- SCRUM-12 --write    publish: carry the plan out
//
//   --accept-ticket-change     publish although the ticket changed after the design (you looked at the change)
//   --overwrite-tms-changes    overwrite TMS cases someone changed since the file last saw them (you looked)
//   --project <CODE>           TMS project, when it is not the one in config/shared-systems.json
//
// It publishes through the same `tms` server Copilot uses. It reports when Jira's browser OAuth
// prevents the CLI from checking the ticket; the publishing skill checks it in the signed-in session.
// Exit code 0: done, or a plan without problems. 2: a person has to decide something first. 1: it broke.
//
// Copilot may run the plan. For --write a hook asks the user, and denies it where nobody can answer.
import { readFileSync, writeFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { parse as parseYaml } from 'yaml';
import type { ApprovableDocument } from './lib/approval.ts';
import { designFile } from './lib/design-review.ts';
import { connectServer, ServerUnavailable, type ServerConnection } from './lib/mcp-client.ts';
import { applyPublish, checkTicket, planPublish, planText, resultText } from './lib/publish.ts';
import { REPO_ROOT } from './lib/test-case-file.ts';

const FLAGS = ['--write', '--accept-ticket-change', '--overwrite-tms-changes'];

function fail(message: string, code = 1): never {
  console.error(message);
  process.exit(code);
}

function defaultProject(): string {
  try {
    const config = JSON.parse(readFileSync(join(REPO_ROOT, 'config', 'shared-systems.json'), 'utf8')) as { tms?: { project?: string } };
    return config.tms?.project ?? '';
  } catch {
    return '';
  }
}

const args = process.argv.slice(2);
const projectAt = args.indexOf('--project');
const unknown = args.filter((a, i) => a.startsWith('--') && a !== '--project' && !FLAGS.includes(a) && i !== projectAt + 1);
const key = args.find((a, i) => !a.startsWith('--') && (projectAt < 0 || i !== projectAt + 1)) ?? '';
if (!key || unknown.length > 0) {
  fail(`${unknown.length > 0 ? `Unknown option ${unknown.join(', ')}.\n` : ''}Usage: npm run design:publish -- <JIRA-KEY> [--write] [--accept-ticket-change] [--overwrite-tms-changes] [--project <CODE>]`);
}
const write = args.includes('--write');
if (write && process.env.QA_FLOW_STAGE) fail('Publishing is not done from inside a pipeline step.');
const project = (projectAt >= 0 ? args[projectAt + 1] : undefined) ?? defaultProject();
if (!project) fail('Which TMS project? Pass --project <CODE>, or set tms.project in config/shared-systems.json.');

let file: string;
try {
  file = designFile(key);
} catch (e) {
  fail((e as Error).message);
}
const shown = relative(REPO_ROOT, file).replaceAll('\\', '/');
const io = { read: () => readFileSync(file, 'utf8'), write: (text: string) => writeFileSync(file, text, 'utf8') };

let doc: ApprovableDocument;
try {
  doc = parseYaml(io.read()) as ApprovableDocument;
} catch (e) {
  fail(`${shown} can't be read: ${(e as Error).message}`);
}

let tms: ServerConnection | undefined;
let jira: ServerConnection | undefined;
let exitCode = 0;
try {
  try {
    tms = await connectServer('tms');
  } catch (e) {
    fail(`The test management system can't be reached: ${(e as Error).message}.`);
  }
  let jiraUnavailable: string | undefined;
  try {
    jira = await connectServer('jira');
  } catch (e) {
    if (!(e instanceof ServerUnavailable)) throw e;
    jiraUnavailable = (e as Error).message;
  }

  const ticketCheck = await checkTicket(doc, jira?.call, jiraUnavailable);
  const plan = await planPublish(doc, tms.call, ticketCheck, {
    project,
    acceptTicketChange: args.includes('--accept-ticket-change'),
    overwriteTmsChanges: args.includes('--overwrite-tms-changes'),
  });

  if (plan.problems.length > 0) {
    console.log(planText(plan));
    exitCode = 2;
  } else if (!write) {
    console.log(planText(plan));
    console.log(`\nNothing was written. To publish: npm run design:publish -- ${doc.ticket} --write`);
  } else {
    const result = await applyPublish(plan, doc, tms.call, io);
    console.log(resultText(plan, result));
    if (!result.published) exitCode = 1;
  }
} catch (e) {
  console.error(`Publishing ${key} failed: ${(e as Error).message}`);
  exitCode = 1;
} finally {
  await tms?.close().catch(() => undefined);
  await jira?.close().catch(() => undefined);
}
process.exit(exitCode);
