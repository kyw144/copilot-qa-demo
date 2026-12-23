// Validation for test-design/<TICKET>/test-cases.yaml files.
// Two layers: the JSON Schema (shape and allowed values) and traceability rules
// that a schema cannot express (unique IDs, every acceptance criterion covered, ...).

import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import Ajv2020 from 'ajv/dist/2020.js';
import addFormats from 'ajv-formats';
import { parse as parseYaml } from 'yaml';
import { unmarkedAssumptions } from './analysis-file.ts';
import { approvalProblem } from './approval.ts';

export const REPO_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..');
export const SCHEMA_PATH = join(REPO_ROOT, 'schemas', 'test-cases.schema.json');
export const TEST_DESIGN_DIR = join(REPO_ROOT, 'test-design');

export interface Criterion {
  id: string;
  text: string;
  source?: string;
  not_covered_reason?: string;
}

export interface TestStep {
  action: string;
  expected: string;
  data?: string;
}

export type CaseAction = 'new' | 'update' | 'retire' | 'keep';

/** Retired and kept cases only point at an existing TMS case, so most fields are optional for them. */
export interface TestCase {
  id: string;
  title: string;
  action?: CaseAction;
  reason?: string;
  objective?: string;
  type?: string;
  behavior?: 'positive' | 'negative' | 'mixed';
  layer?: string;
  priority?: string;
  technique?: string;
  covers?: string[];
  preconditions?: string[];
  steps?: TestStep[];
  test_data?: Record<string, string | number | boolean>;
  tags?: string[];
  /** What the expected results take for granted that the ticket doesn't say. Travels to the TMS with the case. */
  assumptions?: string[];
  automation?: string;
  tms_id?: string | number | null;
  /** The TMS case's `updated_at` as this file last saw it. */
  tms_updated_at?: string;
}

export interface TestCaseDocument {
  ticket: string;
  title: string;
  status: 'draft' | 'reviewed' | 'published';
  suite: string;
  designed_by?: string;
  reviewed_by?: string | null;
  /** Written by `npm run design:approve`: when, and a hash of what was approved. See approval.ts. */
  approval?: { at?: string; hash?: string } | null;
  ticket_updated?: string;
  techniques?: string[];
  acceptance_criteria: Criterion[];
  cases: TestCase[];
}

export interface ValidationResult {
  file: string;
  errors: string[];
  warnings: string[];
}

// The default export's type differs between ESM and CJS builds of these packages; normalise it.
const AjvClass = ((Ajv2020 as unknown as { default?: unknown }).default ?? Ajv2020) as typeof Ajv2020.default;
const applyFormats = ((addFormats as unknown as { default?: unknown }).default ?? addFormats) as typeof addFormats.default;

/** Cases carry one step per tested value, so they run longer than classic one-check cases. */
const MAX_STEPS_BEFORE_WARNING = 12;
/** Fewer steps than this in an end-to-end case is a lookup, not a journey. */
const MIN_E2E_STEPS = 3;

export const actionOf = (tc: TestCase): CaseAction => tc.action ?? 'new';
/** Cases that this ticket creates or changes: the ones the case budget counts. */
export const isWritten = (tc: TestCase) => actionOf(tc) === 'new' || actionOf(tc) === 'update';
/** Cases that cover criteria after publishing: everything except retired ones. */
export const isActive = (tc: TestCase) => actionOf(tc) !== 'retire';

/**
 * The case number behind a tms_id, so SHOPQA-16, shopqa-16 and 16 count as the same case, as they do
 * in the TMS. A file targets one project, so the number alone identifies the case.
 */
export function tmsCaseNumber(tmsId: string | number): string | undefined {
  const match = /^(?:[A-Z][A-Z0-9]*-)?([1-9][0-9]*)$/i.exec(String(tmsId).trim());
  return match?.[1];
}

let compiled: ReturnType<InstanceType<typeof AjvClass>['compile']> | undefined;

function schemaValidator() {
  if (!compiled) {
    const ajv = new AjvClass({ allErrors: true, strict: false });
    applyFormats(ajv);
    compiled = ajv.compile(JSON.parse(readFileSync(SCHEMA_PATH, 'utf8')));
  }
  return compiled;
}

/** Validate an already-parsed document. `file` is only used for messages. */
export function validateDocument(doc: unknown, file = '<document>'): ValidationResult {
  const result: ValidationResult = { file, errors: [], warnings: [] };
  const validate = schemaValidator();

  if (!validate(doc)) {
    // An if/then rule reports its specific error plus a generic 'must match "then" schema'; keep the specific one.
    for (const err of (validate.errors ?? []).filter((e) => e.keyword !== 'if')) {
      const where = err.instancePath || '(root)';
      const extra = err.keyword === 'additionalProperties'
        ? ` '${(err.params as { additionalProperty: string }).additionalProperty}'`
        : err.keyword === 'enum'
          ? ` (allowed: ${(err.params as { allowedValues: unknown[] }).allowedValues.join(', ')})`
          : '';
      result.errors.push(`${where}: ${err.message}${extra}`);
    }
    // Traceability checks assume a well-formed document.
    return result;
  }

  const d = doc as TestCaseDocument;
  const acIds = new Set<string>();
  for (const ac of d.acceptance_criteria) {
    if (acIds.has(ac.id)) result.errors.push(`acceptance_criteria: duplicate id ${ac.id}`);
    acIds.add(ac.id);
  }

  const caseIds = new Set<string>();
  const tmsIds = new Map<string, string>();
  const covered = new Set<string>();
  for (const tc of d.cases) {
    if (caseIds.has(tc.id)) result.errors.push(`cases: duplicate id ${tc.id}`);
    caseIds.add(tc.id);
    if (!tc.id.startsWith(`${d.ticket}-TC-`)) {
      result.errors.push(`${tc.id}: case id must start with '${d.ticket}-TC-'`);
    }
    if (tc.tms_id != null) {
      const caseNumber = tmsCaseNumber(tc.tms_id);
      if (caseNumber === undefined) {
        result.errors.push(`${tc.id}: tms_id '${tc.tms_id}' is not a TMS case id such as SHOPQA-12`);
      } else {
        const other = tmsIds.get(caseNumber);
        if (other) result.errors.push(`${tc.id}: ${tc.tms_id} is the same TMS case as ${other}'s — one TMS case, one entry`);
        tmsIds.set(caseNumber, tc.id);
      }
    }
    if (actionOf(tc) === 'retire' && (tc.steps || tc.covers)) {
      result.errors.push(`${tc.id}: a retired case covers nothing and has no steps — remove 'covers' and 'steps'`);
    }
    for (const ac of tc.covers ?? []) {
      if (!acIds.has(ac)) result.errors.push(`${tc.id}: covers ${ac}, which is not listed in acceptance_criteria`);
      if (isActive(tc)) covered.add(ac);
    }
    const steps = tc.steps?.length ?? 0;
    if (steps > MAX_STEPS_BEFORE_WARNING) {
      result.warnings.push(`${tc.id}: ${steps} steps — keep the values that matter most and list the rest in the analysis`);
    }
    // An end-to-end case is a journey a tester walks through. One or two steps is a lookup ("enter X → see Y"),
    // not a test: either the path to get there is missing, or the check belongs inside another case's journey.
    // Only new cases: an update keeps the steps of the TMS case that still hold, word for word.
    if (actionOf(tc) === 'new' && tc.layer === 'e2e' && steps > 0 && steps < MIN_E2E_STEPS) {
      result.warnings.push(
        `${tc.id}: ${steps} step(s) — an e2e case is a journey: start with the steps that get there the way a user does and check everything that changes, or make this check a step of another case that passes the same spot`,
      );
    }
    if (/^(verify|check|test)( that)?\b/i.test(tc.title)) {
      result.warnings.push(`${tc.id}: title starts with "${tc.title.split(' ')[0]}" — state the expected behaviour instead`);
    }
  }

  for (const ac of d.acceptance_criteria) {
    if (!covered.has(ac.id) && !ac.not_covered_reason) {
      result.errors.push(`${ac.id} is not covered by any case (add a case or set not_covered_reason)`);
    }
  }

  const written = d.cases.filter(isWritten);
  if (written.length > d.acceptance_criteria.length) {
    const what = written.length === d.cases.length ? 'cases' : 'new or updated cases';
    result.warnings.push(
      `${written.length} ${what} for ${d.acceptance_criteria.length} acceptance criteria — write at most one case per criterion ` +
        'and make boundary and partition values steps of that case',
    );
  }

  if (written.length > 0 && !written.some((tc) => tc.behavior === 'negative' || tc.behavior === 'mixed')) {
    result.warnings.push('no invalid-value steps — check invalid inputs, error handling and abuse paths');
  }

  // A reviewed or published file is one a person approved, in the state they approved it.
  const notApproved = approvalProblem(d);
  if (notApproved) result.errors.push(notApproved);

  if (d.status === 'draft') {
    if (!d.ticket_updated) {
      result.warnings.push("no ticket_updated — record the ticket's 'updated' time, or nobody can tell later whether the ticket changed after this design");
    }
    for (const tc of d.cases) {
      if ((actionOf(tc) === 'update' || actionOf(tc) === 'retire') && tc.tms_id != null && !tc.tms_updated_at) {
        result.warnings.push(
          `${tc.id}: no tms_updated_at — copy 'updated_at' from ${tc.tms_id} as you read it, so publishing can stop if a tester changes the case in the meantime`,
        );
      }
    }
  }
  if (d.status === 'published') {
    for (const tc of d.cases) {
      if (tc.tms_id === undefined || tc.tms_id === null) result.errors.push(`${tc.id}: status is 'published' but tms_id is missing`);
    }
  }

  return result;
}

export function validateFile(path: string): ValidationResult {
  const file = relative(REPO_ROOT, path).replaceAll('\\', '/');
  let doc: unknown;
  try {
    doc = parseYaml(readFileSync(path, 'utf8'));
  } catch (e) {
    return { file, errors: [`cannot parse YAML: ${(e as Error).message}`], warnings: [] };
  }
  const result = validateDocument(doc, file);
  // While the design is being written: does every assumption of the analysis show up in a case?
  if (result.errors.length === 0 && (doc as TestCaseDocument).status === 'draft') {
    const analysis = join(dirname(path), 'analysis.md');
    if (existsSync(analysis)) result.warnings.push(...unmarkedAssumptions(readFileSync(analysis, 'utf8'), doc as TestCaseDocument));
  }
  return result;
}

/** All test-design/<TICKET>/test-cases.yaml files under a directory. */
export function findTestCaseFiles(dir = TEST_DESIGN_DIR): string[] {
  let entries: string[];
  try {
    entries = readdirSync(dir);
  } catch {
    return [];
  }
  const found: string[] = [];
  for (const name of entries) {
    const full = join(dir, name);
    if (statSync(full).isDirectory()) found.push(...findTestCaseFiles(full));
    else if (name === 'test-cases.yaml' || name === 'test-cases.yml') found.push(full);
  }
  return found.sort();
}
