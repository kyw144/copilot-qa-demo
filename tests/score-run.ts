// Scores a design against what a good result for its ticket contains, so a run gets a number and
// a list instead of a read-through:
//
//   node tests/score-run.ts test-design/SCRUM-12
//   node tests/score-run.ts "<a saved run>/SCRUM-12" --json
//
// The expectations are in tests/expectations/<KEY>.yaml. They are the answer key, which is why this is
// not an npm script: a Copilot session may run `npm run …`, and the guard hook denies any command that
// names tests/. It also refuses to run inside a pipeline step.

import { existsSync, readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parse as parseYaml } from 'yaml';
import { openQuestions } from '../scripts/lib/analysis-file.ts';
import { isWritten, validateFile, type TestCase, type TestCaseDocument } from '../scripts/lib/test-case-file.ts';

const SCOPES = ['step', 'case', 'criterion', 'question', 'analysis', 'design'] as const;
type Scope = (typeof SCOPES)[number];

type Need = Partial<Record<Scope, string[]>> & { match_case?: boolean };

interface Expectation {
  id: string;
  expect: string;
  check?: 'budget';
  max_cases?: number;
  needs?: Need[];
}

interface ExpectationFile {
  ticket: string;
  expectations: Expectation[];
  extras?: Expectation[];
}

export interface Scored {
  id: string;
  expect: string;
  passed: boolean;
  /** For a failed expectation: the needs that no unit met. */
  missing: string[];
}

export interface Score {
  ticket: string;
  validation: { errors: string[]; warnings: string[] };
  cases: number;
  criteria: number;
  expectations: Scored[];
  extras: Scored[];
  passed: number;
  total: number;
}

const here = dirname(fileURLToPath(import.meta.url));
export const expectationsFile = (ticket: string) => join(here, 'expectations', `${ticket}.yaml`);

const caseText = (tc: TestCase) => JSON.stringify(tc);

function units(scope: Scope, doc: TestCaseDocument, yamlText: string, analysis: string): string[] {
  switch (scope) {
    case 'step':
      return doc.cases.flatMap((tc) => (tc.steps ?? []).map((s) => `${s.action} | ${s.data ?? ''} | ${s.expected}`));
    case 'case':
      return doc.cases.map(caseText);
    case 'criterion':
      return doc.acceptance_criteria.map((ac) => `${ac.id} ${ac.text} ${ac.source ?? ''}`);
    case 'question':
      return openQuestions(analysis).map((question) => question.text);
    case 'analysis':
      return [analysis];
    case 'design':
      return [yamlText];
  }
}

function scoreOne(e: Expectation, doc: TestCaseDocument, yamlText: string, analysis: string): Scored {
  const missing: string[] = [];
  if (e.check === 'budget') {
    const written = doc.cases.filter(isWritten).length;
    if (written > doc.acceptance_criteria.length) missing.push(`${written} cases for ${doc.acceptance_criteria.length} acceptance criteria`);
    if (e.max_cases !== undefined && written > e.max_cases) missing.push(`${written} cases, more than ${e.max_cases}`);
  }
  for (const need of e.needs ?? []) {
    for (const scope of SCOPES) {
      const patterns = need[scope];
      if (!patterns) continue;
      const regexes = patterns.map((p) => new RegExp(p, need.match_case ? 'u' : 'iu'));
      const met = units(scope, doc, yamlText, analysis).some((unit) => regexes.every((r) => r.test(unit)));
      if (!met) missing.push(`no ${scope} matches ${patterns.map((p) => `/${p}/`).join(' and ')}`);
    }
  }
  return { id: e.id, expect: e.expect, passed: missing.length === 0, missing };
}

/** Scores the design in `dir` (a folder with analysis.md and test-cases.yaml). */
export function scoreDesign(dir: string, ticket?: string): Score {
  const casesFile = join(dir, 'test-cases.yaml');
  const yamlText = readFileSync(casesFile, 'utf8');
  const doc = parseYaml(yamlText) as TestCaseDocument;
  const analysisFile = join(dir, 'analysis.md');
  const analysis = existsSync(analysisFile) ? readFileSync(analysisFile, 'utf8') : '';
  const key = ticket ?? doc.ticket;
  const file = expectationsFile(key);
  if (!existsSync(file)) throw new Error(`No expectations for ${key}: ${file} doesn't exist.`);
  const expected = parseYaml(readFileSync(file, 'utf8')) as ExpectationFile;

  const validation = validateFile(casesFile);
  const expectations = expected.expectations.map((e) => scoreOne(e, doc, yamlText, analysis));
  return {
    ticket: key,
    validation: { errors: validation.errors, warnings: validation.warnings },
    cases: doc.cases.filter(isWritten).length,
    criteria: doc.acceptance_criteria.length,
    expectations,
    extras: (expected.extras ?? []).map((e) => scoreOne(e, doc, yamlText, analysis)),
    passed: expectations.filter((e) => e.passed).length,
    total: expectations.length,
  };
}

export function report(score: Score): string {
  const row = (s: Scored) => [`${s.passed ? '✓' : '✗'} ${s.expect}`, ...s.missing.map((m) => `      ${m}`)].join('\n');
  return [
    `${score.ticket}: ${score.passed} of ${score.total} expectations met. ${score.cases} cases for ${score.criteria} criteria, ` +
      `${score.validation.errors.length} validation error(s), ${score.validation.warnings.length} warning(s).`,
    '',
    ...score.expectations.map(row),
    ...(score.extras.length > 0 ? ['', 'Not part of the score:', ...score.extras.map(row)] : []),
    ...score.validation.errors.map((e) => `error:   ${e}`),
    ...score.validation.warnings.map((w) => `warning: ${w}`),
  ].join('\n');
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  if (process.env.QA_FLOW_STAGE) {
    console.error('The scorer holds the answer key and does not run inside a pipeline step.');
    process.exit(1);
  }
  const args = process.argv.slice(2);
  const dir = args.find((a) => !a.startsWith('--'));
  if (!dir) {
    console.error('Usage: node tests/score-run.ts <folder with analysis.md and test-cases.yaml> [--json]');
    process.exit(1);
  }
  try {
    const score = scoreDesign(resolve(dir));
    console.log(args.includes('--json') ? JSON.stringify(score, null, 2) : report(score));
  } catch (e) {
    console.error((e as Error).message);
    process.exit(1);
  }
}
