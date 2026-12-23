// Publishing an approved test design to the test management system, as code.
//
// Publishing has to be exact: the same field mapping every time, no duplicates when it is run twice,
// no overwriting what a tester changed in the meantime. So a script does it, through the same `tms`
// MCP server and the same tools Copilot uses, and Copilot only starts it and shows what it says.
//
// Two steps, so the plan can be read before anything is written:
//   planPublish   reads the file, the ticket and the TMS, and says what would happen and what stops it
//   applyPublish  does it, writes the ids back into the file, and marks it published if all landed
//
// What stops a publish (a "problem"), each of them for a person to decide:
//   - the file is not approved, or changed after its approval
//   - the ticket changed after the version the design is based on
//   - a TMS case the design updates or retires is gone, deprecated, or was changed by someone since
//     the file last saw it

import { isMap, isScalar, isSeq, parseDocument, type Document, type YAMLMap } from 'yaml';
import { approvalProblem, type ApprovableDocument } from './approval.ts';
import type { ToolCaller } from './mcp-client.ts';
import { actionOf, tmsCaseNumber, validateDocument, type CaseAction, type TestCase } from './test-case-file.ts';
import { ASSUMPTIONS_TAG, assumptionLines, changeLine, isAssumptionLine, toTmsCase, type TmsCaseFields } from './tms-mapping.ts';

/**
 * What happens to one case:
 *   create     a new case in the TMS
 *   adopt      a case an earlier, interrupted attempt created: found by its Source line, id written back
 *   update     an existing case gets the fields that differ
 *   unchanged  the TMS case already is what the file says
 *   retire     an existing case is marked deprecated
 *   retired    already retired for this ticket by an earlier attempt
 *   keep       nothing to write: the existing case still holds
 */
export type Op = 'create' | 'adopt' | 'update' | 'unchanged' | 'retire' | 'retired' | 'keep';

export interface PlannedCase {
  id: string;
  title: string;
  action: CaseAction;
  op: Op;
  /** The number of the TMS case, when it exists already. */
  tmsNumber?: number;
  /** create: the whole case. adopt, update, retire: only the fields that change. */
  write?: Record<string, unknown>;
  /** The names of the fields that change, for the plan. */
  changes: string[];
  /** The TMS case's `updated_at` as read while planning. */
  tmsUpdatedAt?: string;
  /**
   * An update or a retirement of a case the design did not write: the steps that case has in the TMS now
   * and loses with this publish. A step the file repeats word for word stays, so it is not listed.
   */
  leaving?: Array<{ action: string; expected: string }>;
}

export interface TicketCheck {
  /** same = the ticket is the version the design is based on; changed = it was updated since; unknown = couldn't tell. */
  state: 'same' | 'changed' | 'unknown';
  note?: string;
  /** Comments added after the version the design is based on. */
  newComments?: Array<{ author: string; created: string; firstLine: string }>;
}

export interface PublishPlan {
  ticket: string;
  project: string;
  suitePath: string;
  /** The id of the target suite, when the whole path exists. */
  suiteId?: number;
  /** The deepest existing suite of the path, and the segments below it that are missing. */
  suiteParentId: number | null;
  missingSuites: string[];
  cases: PlannedCase[];
  /** Cases in the target suite that the file doesn't mention but that may cover the same behaviour. */
  overlaps: Array<{ tmsId: string; title: string; why: string }>;
  ticketCheck: TicketCheck;
  /** Reasons not to publish. A plan with problems is not applied. */
  problems: string[];
  notes: string[];
}

export interface PublishOptions {
  project: string;
  /** Publish although the ticket changed after the design: a person looked at the change. */
  acceptTicketChange?: boolean;
  /** Overwrite TMS cases that were changed since the file last saw them: a person looked at the change. */
  overwriteTmsChanges?: boolean;
}

export interface PublishResult {
  published: boolean;
  created: string[];
  adopted: string[];
  updated: string[];
  retired: string[];
  kept: string[];
  unchanged: string[];
  failed: Array<{ id: string; error: string }>;
  /** A comment for the ticket that links the cases. Posting it is a separate, confirmed step. */
  jiraComment: string;
}

interface TmsCase {
  id: number;
  title: string;
  description?: string;
  preconditions?: string;
  steps?: Array<{ action: string; expected_result?: string; data?: string }>;
  priority?: string;
  severity?: string;
  type?: string;
  behavior?: string;
  layer?: string;
  automation?: string;
  status?: string;
  tags?: string[];
  suite_id?: number | null;
  updated_at?: string;
}

const caseEnumFields = ['priority', 'severity', 'type', 'behavior', 'layer', 'automation', 'status'] as const;
type CaseEnum = typeof caseEnumFields[number];
type RawTmsCase = Omit<TmsCase, CaseEnum | 'tags'> &
  Partial<Record<CaseEnum, string | number | null>> & {
    tags?: Array<string | { title: string }> | null;
  };

interface TmsSystemField {
  slug: string;
  options?: Array<{ id: number; title: string }>;
}

async function listSystemFields(tms: ToolCaller): Promise<TmsSystemField[]> {
  const fields: TmsSystemField[] = [];
  let offset: number | null = 0;
  while (offset !== null) {
    const page: { items: TmsSystemField[]; next_offset: number | null } = await tms('qase_list', {
      entity: 'system_field', fields: ['slug', 'options'], order: 'oldest', limit: 100, offset,
    });
    fields.push(...page.items);
    offset = page.next_offset ?? null;
  }
  return fields;
}

function normalizeCase(raw: RawTmsCase, systemFields: TmsSystemField[]): TmsCase {
  const { priority, severity, type, behavior, layer, automation, status, tags, ...rest } = raw;
  const label = (field: CaseEnum, value: string | number | null | undefined): string | undefined => {
    if (typeof value !== 'number') return value ?? undefined;
    const option = systemFields.find((entry) => entry.slug === field)?.options?.find(({ id }) => id === value);
    if (!option) throw new Error(`Qase case ${raw.id} has an unknown ${field} ID: ${value}`);
    return option.title.trim().toLowerCase();
  };
  return {
    ...rest,
    priority: label('priority', priority),
    severity: label('severity', severity),
    type: label('type', type),
    behavior: label('behavior', behavior),
    layer: label('layer', layer),
    automation: label('automation', automation),
    status: label('status', status),
    tags: tags?.map((tag) => typeof tag === 'string' ? tag : tag.title),
  };
}

interface TmsSuite {
  id: number;
  title: string;
  parent_id: number | null;
}

const ref = (project: string, number: number | undefined) => `${project}-${number}`;
const same = (a: string | undefined, b: string | undefined) => (a ?? '').trim().toLowerCase() === (b ?? '').trim().toLowerCase();
const later = (a: string | undefined, b: string | undefined) => Boolean(a && b && Date.parse(a) > Date.parse(b));

function sameSteps(a: TmsCaseFields['steps'], b: TmsCase['steps']): boolean {
  if (a.length !== (b ?? []).length) return false;
  return a.every((step, i) => {
    const other = b![i]!;
    return step.action.trim() === other.action.trim() && step.expected_result.trim() === (other.expected_result ?? '').trim() && (step.data ?? '').trim() === (other.data ?? '').trim();
  });
}

const stepText = (action: string, expected: string | undefined) => `${action} → ${expected ?? ''}`.replace(/\s+/g, ' ').trim().toLowerCase();

/** The steps of `current` that are in `wanted` under no wording of their own: same action, same expected result. */
function stepsLeaving(current: TmsCase['steps'], wanted: TmsCaseFields['steps']): NonNullable<PlannedCase['leaving']> {
  const kept = new Set(wanted.map((step) => stepText(step.action, step.expected_result)));
  return (current ?? [])
    .filter((step) => !kept.has(stepText(step.action, step.expected_result)))
    .map((step) => ({ action: step.action.trim(), expected: (step.expected_result ?? '').trim() }));
}

/**
 * The description an existing TMS case gets: its own text, with the lines this file owns brought up
 * to date. Whatever else is in it (change lines of other tickets, a note a tester added) stays.
 */
export function mergeDescription(current: string, doc: ApprovableDocument, tc: TestCase): string {
  let lines = current.split(/\r?\n/);
  const action = actionOf(tc);

  if (action !== 'retire') {
    if (tc.objective?.trim()) {
      const objective = `Objective: ${tc.objective.trim()}`;
      const at = lines.findIndex((line) => line.startsWith('Objective:'));
      if (at >= 0) lines[at] = objective;
      else lines = [objective, '', ...lines];
    }
    // This ticket's assumptions: the ones in the file replace the ones in the TMS, after the Source line.
    lines = lines.filter((line) => !isAssumptionLine(line, doc.ticket));
    const assumed = assumptionLines(doc, tc);
    if (assumed.length > 0) {
      const source = lines.findIndex((line) => line.startsWith('Source:'));
      const at = source >= 0 ? source + 1 : lines.findIndex((line) => line.startsWith('Objective:')) + 1;
      lines.splice(at, 0, ...assumed);
    }
  }
  if (action === 'update' || action === 'retire') {
    const change = changeLine(doc, tc);
    if (!lines.includes(change)) lines.push(change);
  }
  return lines.join('\n').trim();
}

/** The tags an existing case gets: its own, plus the file's. Only the assumptions tag is ever taken away. */
function mergeTags(current: string[], wanted: string[]): string[] {
  const merged = [...new Set([...current, ...wanted])];
  return wanted.includes(ASSUMPTIONS_TAG) ? merged : merged.filter((tag) => tag !== ASSUMPTIONS_TAG);
}

/** The fields of `current` that differ from what the file says, as a patch for qase_case_update. */
function patchFor(current: TmsCase, doc: ApprovableDocument, tc: TestCase): Record<string, unknown> {
  const wanted = toTmsCase(doc, tc);
  const patch: Record<string, unknown> = {};
  if (wanted.title.trim() !== current.title.trim()) patch.title = wanted.title;
  if (wanted.preconditions.trim() !== (current.preconditions ?? '').trim()) patch.preconditions = wanted.preconditions;
  if (!sameSteps(wanted.steps, current.steps)) patch.steps = wanted.steps;
  // Not the status: a case someone set to draft in the TMS stays a draft, and retiring is its own action.
  for (const field of ['priority', 'severity', 'type', 'behavior', 'layer', 'automation'] as const) {
    if (!same(wanted[field], current[field])) patch[field] = wanted[field];
  }
  const description = mergeDescription(current.description ?? '', doc, tc);
  if (description !== (current.description ?? '').trim()) patch.description = description;
  const tags = mergeTags(current.tags ?? [], wanted.tags);
  if (tags.join('\n') !== (current.tags ?? []).join('\n')) patch.tags = tags;
  return patch;
}

/** Every case of a suite, page by page. */
async function casesInSuite(tms: ToolCaller, project: string, suiteId: number): Promise<RawTmsCase[]> {
  const found: RawTmsCase[] = [];
  let offset: number | null = 0;
  while (offset !== null) {
    const page: { items: RawTmsCase[]; next_offset: number | null } = await tms('qase_list', {
      entity: 'case', code: project, filters: { suite_id: suiteId }, fields: ['*'], limit: 100, offset,
    });
    found.push(...page.items);
    offset = page.next_offset ?? null;
  }
  return found;
}

/** Whether the ticket is still the version the design is based on. `jira` is absent when a script can't reach it. */
export async function checkTicket(doc: ApprovableDocument, jira: ToolCaller | undefined, unavailable?: string): Promise<TicketCheck> {
  if (!doc.ticket_updated) {
    return { state: 'unknown', note: `the file has no ticket_updated, so nobody can tell whether ${doc.ticket} changed since the design` };
  }
  if (!jira) {
    return { state: 'unknown', note: `${unavailable ?? 'Jira is not reachable from a script'}: check that ${doc.ticket} has not changed since ${doc.ticket_updated}` };
  }
  try {
    const issue = await jira('getJiraIssue', { issueIdOrKey: doc.ticket, fields: ['updated'] });
    const updated: string | undefined = issue?.fields?.updated ?? issue?.updated;
    if (!updated) return { state: 'unknown', note: `Jira returned no "updated" time for ${doc.ticket}` };
    if (!later(updated, doc.ticket_updated)) return { state: 'same' };
    const newComments: NonNullable<TicketCheck['newComments']> = [];
    try {
      const listed = await jira('listJiraIssueComments', { issueIdOrKey: doc.ticket, maxResults: 100, orderBy: '-created' });
      let ownLatest: string | undefined;
      for (const comment of (listed?.comments ?? []) as Array<{ author?: { displayName?: string }; created: string; body?: string }>) {
        if (!later(comment.created, doc.ticket_updated)) continue;
        const firstLine = (comment.body ?? '').split(/\r?\n/).find((line) => line.trim())?.trim() ?? '';
        if (firstLine.startsWith(commentOpening(doc.ticket))) {
          if (!later(ownLatest, comment.created)) ownLatest = comment.created;
          continue;
        }
        newComments.push({ author: comment.author?.displayName ?? 'someone', created: comment.created, firstLine: firstLine.slice(0, 160) });
      }
      // Publishing comments on the ticket, which moves its "updated" time. When that comment is the
      // last thing that happened to the ticket, the requirements are as they were when it was posted.
      if (newComments.length === 0 && ownLatest && Math.abs(Date.parse(updated) - Date.parse(ownLatest)) <= 2000) return { state: 'same' };
    } catch {
      // The comments are a courtesy: the changed time alone already stops the publish.
    }
    return {
      state: 'changed',
      note: `${doc.ticket} was updated on ${updated}, after the version this design is based on (${doc.ticket_updated})`,
      newComments,
    };
  } catch (e) {
    return { state: 'unknown', note: `couldn't read ${doc.ticket} from Jira (${(e as Error).message}): check that it has not changed since ${doc.ticket_updated}` };
  }
}

export async function planPublish(doc: ApprovableDocument, tms: ToolCaller, ticketCheck: TicketCheck, options: PublishOptions): Promise<PublishPlan> {
  const project = options.project;
  const plan: PublishPlan = {
    ticket: doc.ticket, project, suitePath: doc.suite, suiteParentId: null, missingSuites: [], cases: [], overlaps: [], ticketCheck, problems: [], notes: [],
  };

  // 1. Is this file something to publish at all?
  const validation = validateDocument(doc);
  if (validation.errors.length > 0) {
    // The validator also reports a missing or broken approval; that one speaks for itself.
    plan.problems.push(...validation.errors.map((error) => (/approved (this file|it on)/.test(error) ? error : `the file is not valid: ${error}`)));
    return plan;
  }
  if (doc.status === 'draft') {
    plan.problems.push(`the file is a draft: a person approves it first, with \`npm run design:approve -- ${doc.ticket}\``);
    return plan;
  }
  // The validator checked the approval already; this keeps the publisher safe if that ever changes.
  const approval = approvalProblem(doc);
  if (approval) {
    plan.problems.push(approval);
    return plan;
  }

  // 2. Where the cases go.
  // The real server wraps the suites ({ total, count, entities }); an older mock sent a bare array.
  const context: { suites: TmsSuite[] | { entities?: TmsSuite[] } } = await tms('qase_project_context', { code: project });
  const suites: TmsSuite[] = Array.isArray(context.suites) ? context.suites : (context.suites?.entities ?? []);
  const segments = doc.suite.split('/');
  let parentId: number | null = null;
  let depth = 0;
  for (; depth < segments.length; depth++) {
    const segment = segments[depth]!;
    const existing = suites.find((suite) => suite.parent_id === parentId && same(suite.title, segment));
    if (!existing) break;
    parentId = existing.id;
  }
  plan.suiteParentId = parentId;
  plan.missingSuites = segments.slice(depth);
  if (plan.missingSuites.length === 0) plan.suiteId = parentId!;

  // Live Qase responds with numeric system-field IDs and tag objects; resolve the IDs once per plan.
  let systemFields: Promise<TmsSystemField[]> | undefined;
  const normalize = async (raw: RawTmsCase): Promise<TmsCase> => {
    if (caseEnumFields.some((field) => typeof raw[field] === 'number')) {
      systemFields ??= listSystemFields(tms);
      return normalizeCase(raw, await systemFields);
    }
    return normalizeCase(raw, []);
  };
  const inSuite = plan.suiteId === undefined ? [] : await Promise.all((await casesInSuite(tms, project, plan.suiteId)).map(normalize));

  // 3. What happens to each case.
  for (const tc of doc.cases) {
    const action = actionOf(tc);
    const planned: PlannedCase = { id: tc.id, title: tc.title, action, op: 'keep', changes: [] };
    plan.cases.push(planned);

    let current: TmsCase | undefined;
    if (tc.tms_id != null) {
      planned.tmsNumber = Number(tmsCaseNumber(tc.tms_id));
      try {
        current = await normalize(await tms('qase_get', { entity: 'case', code: project, id: planned.tmsNumber, fields: ['*'] }));
      } catch (e) {
        plan.problems.push(`${tc.id}: ${ref(project, planned.tmsNumber)} can't be read from the TMS (${(e as Error).message}). The design is out of date`);
        continue;
      }
    } else if (action === 'new') {
      // An earlier attempt may have created the case and died before writing the id back.
      current = inSuite.find((existing) => (existing.description ?? '').includes(`Source: ${tc.id},`));
      if (current) planned.tmsNumber = current.id;
    }
    planned.tmsUpdatedAt = current?.updated_at;

    if (action === 'keep') {
      if (current!.status === 'deprecated') plan.problems.push(`${tc.id}: keeps ${ref(project, current!.id)}, which is deprecated in the TMS. The design is out of date`);
      continue;
    }

    if (action === 'new' && !current) {
      planned.op = 'create';
      planned.write = toTmsCase(doc, tc) as unknown as Record<string, unknown>;
      const twin = inSuite.find((existing) => same(existing.title, tc.title) && existing.status !== 'deprecated');
      if (twin) plan.overlaps.push({ tmsId: ref(project, twin.id), title: twin.title, why: `same title as ${tc.id}, which is created as a new case` });
      continue;
    }

    const existing = current!;
    // A new case that already has a tms_id was published by this file before. The id is not part of
    // what the reviewer approved, so make sure it names the case this file created: a slip of one
    // digit must not overwrite somebody else's case.
    if (action === 'new' && !(existing.description ?? '').includes(`Source: ${tc.id},`)) {
      plan.problems.push(
        `${tc.id}: its tms_id names ${ref(project, existing.id)} ("${existing.title}"), which this file didn't create: that case has no "Source: ${tc.id}," line. ` +
          'A new case gets its tms_id from the publisher; to change an existing case, give it action: update and a reason',
      );
      continue;
    }
    const changeMade = (existing.description ?? '').split(/\r?\n/).includes(changeLine(doc, tc));
    if (action === 'retire') {
      if (existing.status === 'deprecated') {
        if (changeMade) planned.op = 'retired';
        else plan.problems.push(`${tc.id}: ${ref(project, existing.id)} is already deprecated in the TMS, and not for this ticket. The design is out of date`);
        continue;
      }
      planned.op = 'retire';
      planned.write = {
        status: 'deprecated',
        description: mergeDescription(existing.description ?? '', doc, tc),
        tags: [...new Set([...(existing.tags ?? []), doc.ticket])],
      };
      planned.changes = ['status'];
      planned.leaving = stepsLeaving(existing.steps, []);
    } else {
      if (existing.status === 'deprecated') {
        plan.problems.push(`${tc.id}: ${ref(project, existing.id)} is deprecated in the TMS. The design is out of date`);
        continue;
      }
      const patch = patchFor(existing, doc, tc);
      planned.changes = Object.keys(patch);
      if (planned.changes.length === 0) {
        planned.op = 'unchanged';
        continue;
      }
      planned.op = tc.tms_id == null ? 'adopt' : 'update';
      planned.write = patch;
      // Only for a case the design took over from someone: a file that publishes its own case again replaces its own steps.
      if (action === 'update' && patch.steps) planned.leaving = stepsLeaving(existing.steps, patch.steps as TmsCaseFields['steps']);
    }

    // About to overwrite an existing case: did someone change it since this file last saw it?
    if (tc.tms_updated_at && later(existing.updated_at, tc.tms_updated_at)) {
      const what = `${ref(project, existing.id)} was changed in the TMS on ${existing.updated_at}, after this file last saw it (${tc.tms_updated_at})`;
      if (options.overwriteTmsChanges) plan.notes.push(`${tc.id}: ${what}. Overwritten: the change was looked at.`);
      else plan.problems.push(`${tc.id}: ${what}. Look at what changed there; then design again, or publish with --overwrite-tms-changes`);
    } else if (!tc.tms_updated_at && tc.tms_id != null) {
      plan.notes.push(`${tc.id}: the file has no tms_updated_at for ${ref(project, existing.id)}, so a change a tester made since the design can't be noticed`);
    }
  }

  // 4. Is the ticket still the one the design was made for? It only matters when something gets written.
  const writes = plan.cases.some((planned) => planned.write !== undefined);
  if (ticketCheck.state === 'changed' && writes) {
    if (options.acceptTicketChange) plan.notes.push(`${ticketCheck.note}. Published anyway: the change was looked at.`);
    else plan.problems.unshift(`${ticketCheck.note}. Look at what changed; then design again, or publish with --accept-ticket-change if the cases still hold`);
  } else if (ticketCheck.note) {
    plan.notes.push(ticketCheck.note);
  }
  return plan;
}

const OP_WORDS: Record<Op, string> = {
  create: 'create', adopt: 'take over', update: 'update', unchanged: 'unchanged', retire: 'retire', retired: 'retired already', keep: 'keep',
};

const count = (plan: PublishPlan, ...ops: Op[]) => plan.cases.filter((planned) => ops.includes(planned.op)).length;

/** The plan as Markdown, for the terminal and for the chat. */
export function planText(plan: PublishPlan): string {
  const lines: string[] = [];
  const counts = [
    [count(plan, 'create'), 'to create'], [count(plan, 'adopt', 'update'), 'to update'], [count(plan, 'retire'), 'to retire'],
    [count(plan, 'keep'), 'kept as they are'], [count(plan, 'unchanged', 'retired'), 'already up to date'],
  ].filter(([n]) => (n as number) > 0).map(([n, what]) => `${n} ${what}`);
  const heading = `**${plan.ticket} → ${plan.project} › ${plan.suitePath}**`;
  // A plan that stopped before it looked at the cases has nothing to count.
  lines.push(plan.cases.length === 0 && plan.problems.length > 0 ? heading : `${heading}: ${counts.join(', ') || 'nothing to do'}`);
  if (plan.problems.length > 0) {
    lines.push('', '**Not published. A person decides:**', ...plan.problems.map((problem) => `- ${problem}`));
  }
  if (plan.ticketCheck.newComments?.length) {
    lines.push('', `Comments on ${plan.ticket} since the design:`, ...plan.ticketCheck.newComments.map((c) => `- ${c.created.slice(0, 10)}, ${c.author}: ${c.firstLine}`));
  }
  if (plan.cases.length > 0) {
    if (plan.missingSuites.length > 0) lines.push('', `Suites to create: ${plan.missingSuites.join(' › ')}`);
    lines.push('', '| Case | Does | TMS case | Title | Changes |', '|---|---|---|---|---|');
    for (const planned of plan.cases) {
      const changes = planned.op === 'create' ? '' : planned.changes.join(', ');
      lines.push(`| ${planned.id} | ${OP_WORDS[planned.op]} | ${planned.tmsNumber === undefined ? '—' : ref(plan.project, planned.tmsNumber)} | ${planned.title.replaceAll('|', '\\|')} | ${changes} |`);
    }
  }
  // No model run so far kept every check an update or a retirement should have kept, and the reviews
  // rarely noticed. So the plan shows what goes, where the person deciding reads it.
  const losing = plan.cases.filter((planned) => planned.write !== undefined && (planned.leaving?.length ?? 0) > 0);
  if (losing.length > 0) {
    lines.push('', `Steps that leave the TMS. Each should be something ${plan.ticket} removes, or something its case still checks in other words:`);
    for (const planned of losing) {
      lines.push(`- ${ref(plan.project, planned.tmsNumber)}, ${planned.op === 'retire' ? 'retired' : 'updated'} by ${planned.id}:`);
      for (const step of planned.leaving!) lines.push(`  - ${step.action} → ${step.expected}`);
    }
  }
  if (plan.overlaps.length > 0) {
    lines.push('', 'May overlap, not touched:', ...plan.overlaps.map((overlap) => `- ${overlap.tmsId} "${overlap.title}": ${overlap.why}`));
  }
  if (plan.notes.length > 0) lines.push('', ...plan.notes.map((note) => `Note: ${note}`));
  return lines.join('\n');
}

// -- writing back into the YAML ------------------------------------------------------------------

function caseMap(document: Document, caseId: string): YAMLMap | undefined {
  const cases = document.get('cases');
  if (!isSeq(cases)) return undefined;
  return cases.items.find((item): item is YAMLMap => isMap(item) && item.get('id') === caseId);
}

/** Sets `key` in a map; a new key goes right after `after` instead of at the end. */
function setNear(document: Document, map: YAMLMap, key: string, value: unknown, after: string): void {
  if (map.has(key)) {
    map.set(key, value);
    return;
  }
  const at = map.items.findIndex((pair) => isScalar(pair.key) && pair.key.value === after);
  const pair = document.createPair(key, value);
  if (at >= 0) map.items.splice(at + 1, 0, pair);
  else map.items.push(pair);
}

export interface WriteBack {
  /** Per case id: what the TMS says now. */
  cases: Record<string, { tms_id?: string; tms_updated_at?: string }>;
  status?: 'published';
}

/** The YAML text with ids, TMS timestamps and the status written into it; everything else as it was. */
export function writeBack(yamlText: string, back: WriteBack): string {
  const document = parseDocument(yamlText);
  for (const [caseId, values] of Object.entries(back.cases)) {
    const map = caseMap(document, caseId);
    if (!map) continue;
    if (values.tms_id !== undefined) setNear(document, map, 'tms_id', values.tms_id, 'automation');
    if (values.tms_updated_at !== undefined) setNear(document, map, 'tms_updated_at', values.tms_updated_at, 'tms_id');
  }
  if (back.status) document.set('status', back.status);
  return document.toString({ lineWidth: 0, flowCollectionPadding: false });
}

// -- applying the plan ---------------------------------------------------------------------------

export interface DesignFileIO {
  read: () => string;
  write: (text: string) => void;
}

/** How the comment on the ticket begins. The ticket check knows its own comment by it. */
const commentOpening = (ticket: string) => `Test cases for ${ticket} are in the test management system`;

export function jiraComment(plan: PublishPlan, doc: ApprovableDocument, ids: Record<string, string>): string {
  const rows = plan.cases.map((planned) => `| ${planned.id} | ${ids[planned.id] ?? '—'} | ${planned.action} | ${planned.title.replaceAll('|', '\\|')} |`);
  const counts = (['new', 'update', 'retire', 'keep'] as const)
    .map((action) => [plan.cases.filter((planned) => planned.action === action).length, { new: 'new', update: 'updated', retire: 'retired', keep: 'kept' }[action]] as const)
    .filter(([n]) => n > 0)
    .map(([n, word]) => `${n} ${word}`);
  return [
    `${commentOpening(doc.ticket)}: ${plan.project} › ${plan.suitePath} (${counts.join(', ')}), reviewed by ${doc.reviewed_by}.`,
    '',
    '| Case | TMS | Action | Title |',
    '|---|---|---|---|',
    ...rows,
  ].join('\n');
}

/**
 * Carries out a plan without problems. Ids are written into the file as soon as the TMS returns them,
 * so an interruption never leaves a case that the file doesn't know. One failed update doesn't stop
 * the others; the file is marked published only when everything landed.
 */
export async function applyPublish(plan: PublishPlan, doc: ApprovableDocument, tms: ToolCaller, file: DesignFileIO): Promise<PublishResult> {
  if (plan.problems.length > 0) throw new Error(`The plan has ${plan.problems.length} problem(s); nothing is published until a person has decided them.`);
  const project = plan.project;
  const result: PublishResult = { published: false, created: [], adopted: [], updated: [], retired: [], kept: [], unchanged: [], failed: [], jiraComment: '' };
  const ids: Record<string, string> = {};
  const touched: string[] = [];
  for (const planned of plan.cases) if (planned.tmsNumber !== undefined) ids[planned.id] = ref(project, planned.tmsNumber);

  // Suites first, one level at a time.
  let suiteId = plan.suiteId ?? plan.suiteParentId;
  for (const title of plan.missingSuites) {
    suiteId = (await tms('qase_suite_create', { code: project, title, parent_id: suiteId })).id as number;
  }

  // New cases in one call: all or nothing, ids in the order sent.
  const creates = plan.cases.filter((planned) => planned.op === 'create');
  if (creates.length > 0) {
    try {
      const created: { ids: number[] } = await tms('qase_case_bulk_create', { code: project, cases: creates.map((planned) => ({ ...planned.write, suite_id: suiteId })) });
      creates.forEach((planned, i) => {
        ids[planned.id] = ref(project, created.ids[i]);
        result.created.push(planned.id);
        touched.push(planned.id);
      });
      file.write(writeBack(file.read(), { cases: Object.fromEntries(creates.map((planned) => [planned.id, { tms_id: ids[planned.id] }])) }));
    } catch (e) {
      for (const planned of creates) result.failed.push({ id: planned.id, error: (e as Error).message });
    }
  }

  for (const planned of plan.cases) {
    if (planned.op === 'keep') result.kept.push(planned.id);
    if (planned.op === 'unchanged' || planned.op === 'retired') result.unchanged.push(planned.id);
    if (planned.op !== 'adopt' && planned.op !== 'update' && planned.op !== 'retire') continue;
    try {
      await tms('qase_case_update', { code: project, id: planned.tmsNumber, ...planned.write });
      (planned.op === 'retire' ? result.retired : planned.op === 'adopt' ? result.adopted : result.updated).push(planned.id);
      touched.push(planned.id);
    } catch (e) {
      result.failed.push({ id: planned.id, error: (e as Error).message });
    }
  }

  // What the TMS says now, so the next publish can tell a tester's change from its own.
  const back: WriteBack = { cases: {} };
  for (const planned of plan.cases) {
    const id = ids[planned.id];
    if (!id) continue;
    const entry: WriteBack['cases'][string] = { tms_id: id };
    if (touched.includes(planned.id)) {
      try {
        entry.tms_updated_at = (await tms('qase_get', { entity: 'case', code: project, id: Number(tmsCaseNumber(id)), fields: ['id', 'updated_at'] })).updated_at;
      } catch {
        // Without the timestamp the next publish only loses the check for this case.
      }
    } else if (planned.tmsUpdatedAt && planned.op !== 'keep') {
      entry.tms_updated_at = planned.tmsUpdatedAt;
    }
    // A kept case is only pointed at; its entry in the file stays as the reviewer approved it.
    if (planned.op !== 'keep') back.cases[planned.id] = entry;
  }
  result.published = result.failed.length === 0;
  if (result.published) back.status = 'published';
  file.write(writeBack(file.read(), back));

  result.jiraComment = jiraComment(plan, doc, ids);
  return result;
}

export function resultText(plan: PublishPlan, result: PublishResult): string {
  const part = (ids: string[], word: string) => (ids.length > 0 ? `${ids.length} ${word}` : '');
  const done = [part(result.created, 'created'), part(result.adopted, 'taken over'), part(result.updated, 'updated'), part(result.retired, 'retired'), part(result.kept, 'kept'), part(result.unchanged, 'already up to date')].filter(Boolean);
  const lines = [`**${plan.ticket} → ${plan.project} › ${plan.suitePath}**: ${done.join(', ') || 'nothing to do'}.`];
  if (result.failed.length > 0) {
    lines.push('', '**Not everything landed.** The file stays `reviewed`; run the same command again once the cause is fixed. Nothing is created twice.');
    lines.push(...result.failed.map((failure) => `- ${failure.id}: ${failure.error}`));
  } else {
    const wrote = result.created.length + result.adopted.length + result.updated.length + result.retired.length > 0;
    lines.push('', `test-design/${plan.ticket}/test-cases.yaml ${wrote ? 'is now' : 'is'} \`published\`, with the id of every case.`);
    lines.push('', `A comment for ${plan.ticket}, to post once the user agrees${wrote ? '' : ' (if it is not on the ticket yet)'}:`, '', result.jiraComment);
  }
  if (plan.overlaps.length > 0) {
    lines.push('', 'May overlap, not touched:', ...plan.overlaps.map((overlap) => `- ${overlap.tmsId} "${overlap.title}": ${overlap.why}`));
  }
  return lines.join('\n');
}
