// The QA flow for one ticket as a pipeline instead of an agent that delegates:
//   design → independent review → (one fix round, then a second review) → stop for the human
// Approving and publishing are not stages: a person approves (`npm run design:approve`), and the
// publisher is a script of its own (`npm run design:publish`), so no model session writes to the TMS.
//
// Each stage is one headless Copilot CLI session (copilot -p) that starts with a clean context and
// gets exactly the permissions of that stage. The skills do the work; this script only decides what
// runs next, from files and exit codes, never from what a model says it did. The hand-off between
// stages is the files in test-design/<KEY>/, so nothing gets lost in a message.
//
// Why a script: an agent that delegates can also start the runtime's general-purpose agent, which no
// agent file limits, and it only sees a subagent's last message.

import { existsSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { parse as parseYaml } from 'yaml';
import { TICKET_KEY } from './init-design.ts';
import { openQuestions, verdictOf } from './analysis-file.ts';
import { reviewTable } from './design-review.ts';
import { validateFile, type TestCaseDocument } from './test-case-file.ts';

export type StageName = 'design' | 'review' | 'fix';

export interface Stage {
  name: StageName;
  /** What the stage is asked to do. Only the ticket key varies, so no model output ends up on a command line. */
  prompt: (key: string) => string;
  /** --allow-tool rules. Nobody can answer a question in a headless run, so anything not listed is refused. */
  allow: string[];
  /** --deny-tool rules. They win over every allow. */
  deny: string[];
  /** Environment variables for this stage's session only. */
  env: Record<string, string>;
}

const JIRA_READ = ['jira(getAccessibleAtlassianResources)', 'jira(getJiraIssue)', 'jira(listJiraIssueComments)'];
const TMS_READ = ['tms(qase_project_context)', 'tms(qase_list)', 'tms(qase_get)'];
/** File edits only under test-design/. Everything else in the repository stays read-only for every stage. */
const DESIGN_FILES = 'write(test-design/**)';
/** The project's own scripts (validate, design:init, design:review), and no other shell command. */
const PROJECT_SCRIPTS = 'shell(npm run)';

const DESIGN_ALLOW = [DESIGN_FILES, PROJECT_SCRIPTS, ...JIRA_READ, 'jira(searchJiraIssuesUsingJql)', ...TMS_READ];

/** Who may do what, per stage. No stage can write to Jira or the TMS. tests/flow.test.ts keeps it that way. */
export const STAGES: Record<StageName, Stage> = {
  design: {
    name: 'design',
    prompt: (key) => `Analyse ${key} and design its test cases.`,
    allow: DESIGN_ALLOW,
    deny: [],
    env: {},
  },
  review: {
    name: 'review',
    prompt: (key) => `Review test-design/${key}/test-cases.yaml against ${key}.`,
    allow: [...JIRA_READ, ...TMS_READ],
    deny: ['write', 'shell'],
    env: {},
  },
  fix: {
    name: 'fix',
    prompt: (key) =>
      `An independent review of the test design for ${key} is in test-design/${key}/review.md. ` +
      `Fix the findings it marks as blocking in test-design/${key}/, and only those: the other findings are for the human reviewer. ` +
      `Check each one against the ticket first, then validate the file and show the review table again.`,
    allow: DESIGN_ALLOW,
    deny: [],
    env: {},
  },
};

/** Set for every stage's session. The commands that are a person's to run refuse to start when they see it. */
export const INSIDE_FLOW_ENV = 'QA_FLOW_STAGE';

export interface SessionFiles {
  /** Markdown transcript of the session (--share). */
  transcript: string;
  /** Token and credit usage of the session as JSON (--usage-output-file). */
  usage: string;
}

/** The Copilot CLI arguments of one stage. */
export function copilotArgs(stage: Stage, key: string, files: SessionFiles, model?: string, maxAiCredits?: number): string[] {
  return [
    ...(model ? ['--model', model] : []),
    ...(maxAiCredits ? ['--max-ai-credits', String(maxAiCredits)] : []),
    '-p', stage.prompt(key),
    '--silent',
    '--trust-folder',
    '--no-ask-user',
    `--allow-tool=${stage.allow.join(', ')}`,
    ...(stage.deny.length > 0 ? [`--deny-tool=${stage.deny.join(', ')}`] : []),
    `--share=${files.transcript}`,
    `--usage-output-file=${files.usage}`,
  ];
}

export interface ReviewResult {
  blocking: number;
  shouldFix: number;
  nits: number;
  /** False when the answer was cut off: a count line, but fewer blocking rows than it counts. */
  complete: boolean;
}

const COUNT_LINE = /Findings:\s*\**\s*(\d+)\s+blocking\s*,\s*(\d+)\s+should[ -]fix\s*,\s*(\d+)\s+nits?/i;

/**
 * A session can answer more than once: the CLI compacts a long conversation, and the model then reads
 * the files again and writes its review a second time. The last answer is the one it stands by, so
 * what comes before the line of the last count is dropped. An answer with one count line is kept whole.
 */
export function lastReview(answer: string): string {
  const starts = [...answer.matchAll(new RegExp(COUNT_LINE.source, 'gi'))].map((match) => match.index);
  if (starts.length < 2) return answer;
  return answer.slice(answer.lastIndexOf('\n', starts.at(-1)!) + 1);
}

/**
 * Reads the count line the test-case-review skill starts its answer with. Returns undefined when
 * there is none: the answer is then not a review this script can act on.
 */
export function parseReview(answer: string): ReviewResult | undefined {
  const text = lastReview(answer);
  const match = COUNT_LINE.exec(text);
  if (!match) return undefined;
  const [blocking, shouldFix, nits] = [Number(match[1]), Number(match[2]), Number(match[3])];
  const blockingRows = text
    .split(/\r?\n/)
    .filter((line) => /^\s*\|\s*[*_`]*blocking[*_`]*\s*\|/i.test(line)).length;
  return { blocking, shouldFix, nits, complete: blockingRows >= blocking };
}

export interface StageRun {
  exitCode: number;
  /** The session's final answer. */
  answer: string;
}

export interface FlowDeps {
  /** Runs one stage as a Copilot session and resolves when it has ended. */
  runStage: (stage: Stage, key: string, label: string) => Promise<StageRun>;
  /** The repository root: test-design/<KEY>/ is read and written below it. */
  root: string;
  log: (line: string) => void;
  now?: () => Date;
}

export type FlowOutcome =
  // `review` is the last review. After a fix round, `firstReview` is the one before it.
  | { result: 'ready-for-human'; review: ReviewResult; rounds: number; firstReview?: ReviewResult }
  | { result: 'blocking-findings-remain'; review: ReviewResult; rounds: number; firstReview?: ReviewResult }
  | { result: 'not-ready' }
  | { result: 'invalid-design'; errors: string[] }
  | { result: 'review-unreadable' }
  | { result: 'stage-failed'; stage: string; exitCode: number };

/** Exit code of `npm run flow` for each outcome: 0 = go on, 2 = a human has to decide, 1 = something broke. */
export function exitCodeOf(outcome: FlowOutcome): number {
  if (outcome.result === 'ready-for-human') return 0;
  if (outcome.result === 'blocking-findings-remain' || outcome.result === 'not-ready') return 2;
  return 1;
}

export function checkKey(rawKey: string): string {
  const key = rawKey.trim().toUpperCase();
  if (!TICKET_KEY.test(key)) throw new Error(`"${rawKey}" is not a Jira key such as SCRUM-12.`);
  return key;
}

const designDir = (root: string, key: string) => join(root, 'test-design', key);

function reviewFile(key: string, rounds: Array<{ answer: string; at: Date }>): string {
  // Newest round first: that is the one the human acts on.
  const sections = [...rounds]
    .map((round, i) => ({ ...round, number: i + 1 }))
    .reverse()
    .map((round) => `## Round ${round.number} (${round.at.toISOString().slice(0, 16).replace('T', ' ')} UTC)\n\n${round.answer.trim()}\n`);
  return [
    `# ${key}: independent review of the test design`,
    '',
    'Written by `npm run flow` from the answers of the test-case-review skill. The reviewer edits nothing;',
    'findings marked blocking went back to the designer once, the others are for the human reviewer.',
    '',
    ...sections,
  ].join('\n');
}

/** One review in a new session. A cut-off or unreadable answer is asked for once more. */
async function review(deps: FlowDeps, key: string, round: number): Promise<{ answer: string; parsed: ReviewResult } | { failed: FlowOutcome }> {
  for (const attempt of [1, 2]) {
    const run = await deps.runStage(STAGES.review, key, `review-${round}${attempt > 1 ? '-again' : ''}`);
    if (run.exitCode !== 0) return { failed: { result: 'stage-failed', stage: 'review', exitCode: run.exitCode } };
    const answer = lastReview(run.answer);
    if (answer.length < run.answer.length) deps.log('The review session answered more than once. Its last answer is the review; the transcript has the others.');
    const parsed = parseReview(answer);
    if (parsed?.complete) return { answer, parsed };
    deps.log(parsed ? 'The review counts more blocking findings than its table shows: it was cut off.' : 'The review has no "Findings: N blocking, …" line.');
    if (attempt === 1) deps.log('Asking for the review once more, in a new session.');
  }
  return { failed: { result: 'review-unreadable' } };
}

/** design → review → (fix → review) → stop for the human. `from: 'review'` skips the design stage. */
export async function runFlow(rawKey: string, deps: FlowDeps, options: { from?: 'design' | 'review' } = {}): Promise<FlowOutcome> {
  const key = checkKey(rawKey);
  const dir = designDir(deps.root, key);
  const casesFile = join(dir, 'test-cases.yaml');
  const now = deps.now ?? (() => new Date());

  if (options.from !== 'review') {
    const design = await deps.runStage(STAGES.design, key, 'design');
    if (design.exitCode !== 0) return { result: 'stage-failed', stage: 'design', exitCode: design.exitCode };
  }
  if (!existsSync(casesFile)) {
    // An analysis without test cases is the skill's "Not ready" verdict: the ticket needs answers first.
    if (existsSync(join(dir, 'analysis.md'))) return { result: 'not-ready' };
    return { result: 'stage-failed', stage: 'design', exitCode: 0 };
  }
  let validation = validateFile(casesFile);
  if (validation.errors.length > 0) return { result: 'invalid-design', errors: validation.errors };

  // The second reviewer must judge the files, not the first review, so review.md is not there while it reads.
  const reviewPath = join(dir, 'review.md');
  rmSync(reviewPath, { force: true });
  const rounds: Array<{ answer: string; at: Date }> = [];

  const first = await review(deps, key, 1);
  if ('failed' in first) return first.failed;
  rounds.push({ answer: first.answer, at: now() });
  writeFileSync(reviewPath, reviewFile(key, rounds), 'utf8');
  if (first.parsed.blocking === 0) return { result: 'ready-for-human', review: first.parsed, rounds: 1 };

  deps.log(`${first.parsed.blocking} blocking finding(s): one fix round.`);
  const fix = await deps.runStage(STAGES.fix, key, 'fix');
  if (fix.exitCode !== 0) return { result: 'stage-failed', stage: 'fix', exitCode: fix.exitCode };
  validation = validateFile(casesFile);
  if (validation.errors.length > 0) return { result: 'invalid-design', errors: validation.errors };

  rmSync(reviewPath, { force: true });
  const second = await review(deps, key, 2);
  // Whatever happens next, the first review must not be lost.
  if ('failed' in second) {
    writeFileSync(reviewPath, reviewFile(key, rounds), 'utf8');
    return second.failed;
  }
  rounds.push({ answer: second.answer, at: now() });
  writeFileSync(reviewPath, reviewFile(key, rounds), 'utf8');
  return second.parsed.blocking === 0
    ? { result: 'ready-for-human', review: second.parsed, rounds: 2, firstReview: first.parsed }
    : { result: 'blocking-findings-remain', review: second.parsed, rounds: 2, firstReview: first.parsed };
}

function readDesign(file: string): TestCaseDocument {
  return parseYaml(readFileSync(file, 'utf8')) as TestCaseDocument;
}

/** What to tell the human when the pipeline stops, including the review table generated from the YAML. */
export function summary(key: string, outcome: FlowOutcome, root: string): string {
  const casesFile = join(designDir(root, key), 'test-cases.yaml');
  const table = () => (existsSync(casesFile) ? `\n${reviewTable(readDesign(casesFile))}\n` : '');
  const counts = (r: ReviewResult) => `${r.blocking} blocking, ${r.shouldFix} should fix, ${r.nits} nits`;
  // The fix round is told to leave everything that isn't blocking, and the second reviewer never sees the first
  // review. So what the first review left for the human is only in review.md, unless this line points at it.
  const leftByFirstReview = (first: ReviewResult | undefined) =>
    first && first.shouldFix + first.nits > 0
      ? [
          `The first review also counted ${first.shouldFix} should fix and ${first.nits} nits. The fix round left those for you, and the second`,
          `review read the files without the first one, so it may not repeat them: read both rounds in test-design/${key}/review.md.`,
        ]
      : [];
  const analysisFile = join(designDir(root, key), 'analysis.md');
  const analysis = () => {
    if (!existsSync(analysisFile)) return '';
    const text = readFileSync(analysisFile, 'utf8');
    const verdict = { ready: 'Ready', 'ready-with-questions': 'Ready with questions', 'not-ready': 'Not ready' }[verdictOf(text) ?? 'ready'];
    const questions = openQuestions(text).length;
    return `Analysis: ${verdictOf(text) ? verdict : 'no verdict found'}, ${questions} open question(s) in test-design/${key}/analysis.md.`;
  };
  switch (outcome.result) {
    case 'ready-for-human':
      return [
        outcome.rounds > 1
          ? `${key} is designed and independently reviewed. The second review, after one fix round: ${counts(outcome.review)}.`
          : `${key} is designed and independently reviewed: ${counts(outcome.review)}.`,
        ...leftByFirstReview(outcome.firstReview),
        analysis(),
        table(),
        `Your turn: read the cases and test-design/${key}/review.md, and recompute the amounts yourself: a review is a second`,
        `opinion, not a proof. When you are satisfied:`,
        `  npm run design:approve -- ${key}            your approval, which no later edit survives`,
        `  npm run design:publish -- ${key}            the plan: what would be created, updated and retired`,
        `  npm run design:publish -- ${key} --write    publish`,
      ].join('\n');
    case 'blocking-findings-remain':
      return [
        `${key} is NOT ready to publish: after one fix round the second review still has ${counts(outcome.review)}.`,
        ...leftByFirstReview(outcome.firstReview),
        analysis(),
        table(),
        `The findings are in test-design/${key}/review.md, newest round first. Decide them yourself, or change the cases in a chat.`,
      ].join('\n');
    case 'not-ready':
      return `${key} is not ready for test design: test-design/${key}/analysis.md has the open questions and no test cases were written.`;
    case 'invalid-design':
      return [`test-design/${key}/test-cases.yaml does not validate, so the pipeline stopped:`, ...outcome.errors.map((e) => `  - ${e}`)].join('\n');
    case 'review-unreadable':
      return `Two reviews in a row had no usable "Findings: N blocking, N should fix, N nits" line. Read the transcripts, then run the review again: npm run flow -- ${key} --from review`;
    case 'stage-failed':
      return outcome.exitCode === 0
        ? `The ${outcome.stage} stage ended without writing test-design/${key}/. Read its transcript.`
        : `The ${outcome.stage} stage failed with exit code ${outcome.exitCode}. Read its transcript.`;
  }
}

/** Where one run keeps its transcripts and usage files. */
export function sessionFiles(runDir: string, label: string): SessionFiles {
  return { transcript: join(runDir, `${label}.md`), usage: join(runDir, `${label}.usage.json`) };
}
