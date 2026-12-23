// The mock test management system's data layer, modelled on Qase (https://qase.io):
// projects with a code, nested suites, cases with Qase's system fields and steps, test runs.
// State lives in .demo-state/tms.json and is seeded from mock-data/tms/seed.json on first use.
// The file is re-read on every call, so `npm run demo:reset` takes effect without a restart.

import { existsSync, readFileSync } from 'node:fs';
import { readJsonFile, writeJsonFileAtomic } from '../../shared/state.ts';

/**
 * Qase's default system fields. Like Qase, the mock accepts a label ("high"), a slug
 * ("to-be-automated") or the numeric id as a string ("1"), and stores the label.
 */
export const SYSTEM_FIELDS = {
  priority: { 0: 'not set', 1: 'high', 2: 'medium', 3: 'low' },
  severity: { 0: 'not set', 1: 'blocker', 2: 'critical', 3: 'major', 4: 'normal', 5: 'minor', 6: 'trivial' },
  type: {
    1: 'other', 2: 'functional', 3: 'smoke', 4: 'regression', 5: 'security', 6: 'usability',
    7: 'performance', 8: 'acceptance', 9: 'compatibility', 10: 'integration', 11: 'exploratory',
  },
  layer: { 0: 'not set', 1: 'e2e', 2: 'api', 3: 'unit' },
  behavior: { 1: 'not set', 2: 'positive', 3: 'negative', 4: 'destructive' },
  status: { 0: 'actual', 1: 'draft', 2: 'deprecated' },
  automation: { 0: 'manual', 1: 'to be automated', 2: 'automated' },
} as const satisfies Record<string, Record<number, string>>;

export type SystemField = keyof typeof SYSTEM_FIELDS;
const DEFAULTS: Record<SystemField, string> = {
  priority: 'not set',
  severity: 'not set',
  type: 'other',
  layer: 'not set',
  behavior: 'not set',
  status: 'actual',
  automation: 'manual',
};

export interface TmsProject {
  code: string;
  title: string;
  description?: string;
}

export interface TmsSuite {
  id: number;
  project: string;
  title: string;
  parent_id: number | null;
  description?: string;
  preconditions?: string;
}

export interface TmsStep {
  position: number;
  action: string;
  expected_result: string;
  data?: string;
}

export interface TmsCase {
  id: number;
  project: string;
  suite_id: number | null;
  title: string;
  description: string;
  preconditions: string;
  postconditions: string;
  priority: string;
  severity: string;
  type: string;
  layer: string;
  behavior: string;
  status: string;
  automation: string;
  tags: string[];
  steps: TmsStep[];
  author: string;
  created_at: string;
  updated_at: string;
}

export interface TmsRun {
  id: number;
  project: string;
  title: string;
  description: string;
  cases: number[];
  tags: string[];
  status: 'active' | 'complete';
  created_at: string;
}

interface TmsState {
  version: 1;
  projects: TmsProject[];
  suites: TmsSuite[];
  cases: TmsCase[];
  runs: TmsRun[];
}

export interface StepInput {
  action: string;
  expected_result?: string;
  data?: string;
}

export interface CaseInput {
  title: string;
  description?: string;
  preconditions?: string;
  postconditions?: string;
  priority?: string;
  severity?: string;
  type?: string;
  layer?: string;
  behavior?: string;
  status?: string;
  automation?: string;
  suite_id?: number | null;
  tags?: string[];
  steps?: StepInput[];
}

export type CasePatch = Partial<CaseInput>;

export type Entity = 'project' | 'suite' | 'case' | 'run';
export const ENTITIES: Entity[] = ['project', 'suite', 'case', 'run'];

/** Filters each list accepts — an unknown filter is refused with this list, as Qase's MCP server does. */
export const LIST_FILTERS: Record<Entity, string[]> = {
  project: [],
  suite: ['search'],
  case: ['search', 'suite_id', 'priority', 'severity', 'type', 'layer', 'behavior', 'status', 'automation'],
  run: ['search', 'status'],
};

const COMPACT_FIELDS: Record<Entity, string[]> = {
  project: ['code', 'title', 'counts'],
  suite: ['id', 'title', 'parent_id', 'cases_count'],
  case: ['id', 'title', 'suite_id', 'priority', 'severity', 'type', 'status', 'automation', 'tags', 'updated_at'],
  run: ['id', 'title', 'status', 'cases', 'created_at'],
};

export interface ListOptions {
  code?: string;
  filters?: Record<string, unknown>;
  order?: 'newest' | 'oldest';
  limit?: number;
  offset?: number;
  fields?: string[];
}

export class TmsError extends Error {}

export interface TmsStoreOptions {
  stateFile: string;
  seedFile: string;
  author?: string;
  now?: () => Date;
}

export class TmsStore {
  readonly author: string;
  private readonly opts: TmsStoreOptions;
  private readonly now: () => Date;

  constructor(opts: TmsStoreOptions) {
    this.opts = opts;
    this.author = opts.author ?? 'Marta Hnatiuk (QA Engineer)';
    this.now = opts.now ?? (() => new Date());
  }

  // -- read -----------------------------------------------------------------------------------

  /** Everything an agent needs before writing: project, suite tree, users, available field values. */
  projectContext(code: string) {
    const s = this.load();
    const p = this.project(s, code);
    const suites = s.suites
      .filter((x) => x.project === p.code)
      .map((x) => ({ id: x.id, title: x.title, parent_id: x.parent_id, path: this.suitePath(s, x.id), cases_count: this.caseCount(s, x.id) }))
      .sort((a, b) => a.path.localeCompare(b.path));
    // The real server (@qase/mcp-server 3, checked 2026-12-07) wraps every collection like this.
    const page = <T>(entities: T[]) => ({ total: entities.length, filtered: entities.length, count: entities.length, entities });
    return {
      project: { code: p.code, title: p.title, description: p.description ?? '', counts: this.counts(s, p.code) },
      suites: page(suites),
      milestones: page([]),
      environments: page([]),
      custom_fields: { total: 0, entities: [] },
      users: page([{ id: 1, name: this.author }]),
      system_fields: Object.fromEntries(Object.entries(SYSTEM_FIELDS).map(([f, values]) => [f, Object.values(values)])),
      coverage: { suites: { total: suites.length, loaded: suites.length, truncated: false } },
    };
  }

  list(entity: Entity, opts: ListOptions = {}) {
    const s = this.load();
    const filters = opts.filters ?? {};
    const unknown = Object.keys(filters).filter((f) => !LIST_FILTERS[entity].includes(f));
    if (unknown.length > 0) {
      throw new TmsError(`Unknown filter(s) for ${entity}: ${unknown.join(', ')}. Allowed: ${LIST_FILTERS[entity].join(', ') || 'none'}.`);
    }
    let rows: Record<string, unknown>[];
    if (entity === 'project') {
      rows = s.projects.map((p) => this.projectJson(s, p));
    } else {
      const code = this.project(s, this.requireCode(entity, opts.code)).code;
      if (entity === 'suite') rows = s.suites.filter((x) => x.project === code).map((x) => this.suiteJson(s, x));
      else if (entity === 'run') rows = s.runs.filter((r) => r.project === code).map((r) => ({ ...r }));
      else rows = s.cases.filter((c) => c.project === code).map((c) => this.caseJson(s, c));
      rows = rows.filter((row) => this.matchesFilters(entity, row, filters));
    }
    // Newest first by default, like Qase.
    rows.sort((a, b) => (Number(b.id ?? 0) - Number(a.id ?? 0)) * (opts.order === 'oldest' ? -1 : 1));
    const offset = Math.max(0, opts.offset ?? 0);
    const limit = Math.min(Math.max(1, opts.limit ?? 25), 100);
    const page = rows.slice(offset, offset + limit);
    const nextOffset = offset + page.length < rows.length ? offset + page.length : null;
    return {
      entity,
      total: rows.length,
      count: page.length,
      offset,
      next_offset: nextOffset,
      truncated: false,
      items: page.map((row) => project(row, opts.fields, COMPACT_FIELDS[entity])),
    };
  }

  get(entity: Entity, id: number | string, code?: string, fields?: string[]) {
    const s = this.load();
    if (entity === 'project') {
      return project(this.projectJson(s, this.project(s, String(id))), fields, undefined);
    }
    const c = this.project(s, this.requireCode(entity, code)).code;
    const numeric = this.numericId(c, id);
    let row: Record<string, unknown> | undefined;
    if (entity === 'suite') {
      const x = s.suites.find((y) => y.project === c && y.id === numeric);
      row = x && this.suiteJson(s, x);
    } else if (entity === 'run') {
      const r = s.runs.find((y) => y.project === c && y.id === numeric);
      row = r && { ...r };
    } else {
      const x = s.cases.find((y) => y.project === c && y.id === numeric);
      row = x && this.caseJson(s, x);
    }
    if (!row) throw new TmsError(`${entity} ${id} not found in project ${c}.`);
    return project(row, fields, undefined);
  }

  // -- write ----------------------------------------------------------------------------------

  createSuite(code: string, input: { title: string; description?: string; preconditions?: string; parent_id?: number | null }) {
    const s = this.load();
    const c = this.project(s, code).code;
    const title = input.title?.trim();
    if (!title) throw new TmsError('title is required.');
    const parentId = input.parent_id ?? null;
    if (parentId !== null && !s.suites.some((x) => x.id === parentId && x.project === c)) {
      throw new TmsError(`Parent suite ${parentId} not found in project ${c}.`);
    }
    const sibling = s.suites.find((x) => x.project === c && x.parent_id === parentId && x.title.toLowerCase() === title.toLowerCase());
    const suite: TmsSuite = {
      id: nextId(s.suites),
      project: c,
      title,
      parent_id: parentId,
      ...(input.description ? { description: input.description } : {}),
      ...(input.preconditions ? { preconditions: input.preconditions } : {}),
    };
    s.suites.push(suite);
    this.save(s);
    return {
      id: suite.id,
      path: this.suitePath(s, suite.id),
      // Qase allows duplicate suite titles; the mock creates it too but says so.
      ...(sibling ? { warning: `A suite with the same title already exists here (id ${sibling.id}).` } : {}),
    };
  }

  createCase(code: string, input: CaseInput) {
    return { id: this.createCases(code, [input]).ids[0] };
  }

  /** Up to 100 cases in one request. All-or-nothing: one invalid case rejects the batch. Ids come back in submission order. */
  createCases(code: string, inputs: CaseInput[]) {
    if (inputs.length < 1 || inputs.length > 100) throw new TmsError('cases must contain 1 to 100 items.');
    const s = this.load();
    const c = this.project(s, code).code;
    const problems: string[] = [];
    const normalised = inputs.map((input, i) => {
      try {
        return this.normaliseCase(s, c, input, `cases[${i}]`, true);
      } catch (e) {
        problems.push((e as Error).message);
        return undefined;
      }
    });
    if (problems.length > 0) throw new TmsError(`Nothing was created:\n- ${problems.join('\n- ')}`);

    const timestamp = this.now().toISOString();
    const ids: number[] = [];
    for (const n of normalised as Array<Omit<TmsCase, 'id' | 'project' | 'author' | 'created_at' | 'updated_at'>>) {
      const created: TmsCase = { id: nextId(s.cases.filter((x) => x.project === c)), project: c, ...n, author: this.author, created_at: timestamp, updated_at: timestamp };
      s.cases.push(created);
      ids.push(created.id);
    }
    this.save(s);
    return { ids };
  }

  updateCase(code: string, id: number | string, patch: CasePatch) {
    const s = this.load();
    const c = this.project(s, code).code;
    const numeric = this.numericId(c, id);
    const existing = s.cases.find((x) => x.project === c && x.id === numeric);
    if (!existing) throw new TmsError(`case ${id} not found in project ${c}.`);
    const fields = Object.entries(patch).filter(([, v]) => v !== undefined);
    if (fields.length === 0) throw new TmsError('Nothing to change: pass at least one field besides code and id.');
    const n = this.normaliseCase(s, c, { title: existing.title, ...patch }, `case ${numeric}`, false);
    for (const [k] of fields) (existing as unknown as Record<string, unknown>)[k] = (n as unknown as Record<string, unknown>)[k];
    existing.updated_at = this.now().toISOString();
    this.save(s);
    return { id: existing.id };
  }

  createRun(code: string, input: { title: string; description?: string; cases?: number[]; tags?: string[] }) {
    const s = this.load();
    const c = this.project(s, code).code;
    if (!input.title?.trim()) throw new TmsError('title is required.');
    const missing = (input.cases ?? []).filter((id) => !s.cases.some((x) => x.project === c && x.id === id));
    if (missing.length > 0) throw new TmsError(`case(s) not found in project ${c}: ${missing.join(', ')}`);
    const run: TmsRun = {
      id: nextId(s.runs),
      project: c,
      title: input.title.trim(),
      description: input.description ?? '',
      cases: input.cases ?? [],
      tags: input.tags ?? [],
      status: 'active',
      created_at: this.now().toISOString(),
    };
    s.runs.push(run);
    this.save(s);
    return { id: run.id };
  }

  // -- helpers --------------------------------------------------------------------------------

  private normaliseCase(s: TmsState, code: string, input: CaseInput, label: string, isNew: boolean) {
    const title = input.title?.trim();
    if (!title) throw new TmsError(`${label}: title is required`);
    if (title.length > 255) throw new TmsError(`${label}: title is longer than 255 characters`);
    if (input.suite_id != null && !s.suites.some((x) => x.id === input.suite_id && x.project === code)) {
      throw new TmsError(`${label}: suite ${input.suite_id} not found in project ${code}`);
    }
    const field = (name: SystemField): string => {
      const raw = input[name];
      if (raw === undefined || raw === null || raw === '') return DEFAULTS[name];
      const resolved = resolveSystemValue(name, String(raw));
      if (!resolved) {
        throw new TmsError(`${label}: '${raw}' is not a valid ${name} (use one of: ${Object.values(SYSTEM_FIELDS[name]).join(', ')})`);
      }
      return resolved;
    };
    const steps = (input.steps ?? []).map((st, i) => {
      if (!st.action?.trim()) throw new TmsError(`${label}: step ${i + 1} has no action`);
      return { position: i + 1, action: st.action, expected_result: st.expected_result ?? '', ...(st.data ? { data: st.data } : {}) };
    });
    return {
      suite_id: input.suite_id ?? null,
      title,
      description: input.description ?? '',
      preconditions: input.preconditions ?? '',
      postconditions: input.postconditions ?? '',
      priority: field('priority'),
      severity: field('severity'),
      type: field('type'),
      layer: field('layer'),
      behavior: field('behavior'),
      status: field('status'),
      automation: field('automation'),
      tags: input.tags ?? [],
      steps: isNew || input.steps ? steps : [],
    };
  }

  private matchesFilters(entity: Entity, row: Record<string, unknown>, filters: Record<string, unknown>): boolean {
    return Object.entries(filters).every(([key, value]) => {
      if (value === undefined || value === null || value === '') return true;
      if (key === 'search') {
        const hay = entity === 'case'
          ? [row.title, row.description, row.preconditions, ...((row.steps as TmsStep[]) ?? []).map((st) => `${st.action} ${st.expected_result}`)].join(' ')
          : String(row.title ?? '');
        return hay.toLowerCase().includes(String(value).toLowerCase());
      }
      if (key === 'suite_id') return Number(row.suite_id) === Number(value);
      if (entity === 'case' && key in SYSTEM_FIELDS) {
        const wanted = String(value).split(',').map((v) => resolveSystemValue(key as SystemField, v.trim()));
        return wanted.includes(String(row[key]));
      }
      return String(row[key]).toLowerCase() === String(value).toLowerCase();
    });
  }

  private requireCode(entity: Entity, code: string | undefined): string {
    if (!code) throw new TmsError(`code (the project code) is required for ${entity}.`);
    return code;
  }

  private load(): TmsState {
    return readJsonFile<TmsState>(this.opts.stateFile, () => {
      if (!existsSync(this.opts.seedFile)) return { version: 1, projects: [], suites: [], cases: [], runs: [] };
      return JSON.parse(readFileSync(this.opts.seedFile, 'utf8')) as TmsState;
    });
  }

  private save(state: TmsState): void {
    writeJsonFileAtomic(this.opts.stateFile, state);
  }

  private project(s: TmsState, code: string): TmsProject {
    const p = s.projects.find((x) => x.code.toLowerCase() === code.trim().toLowerCase());
    if (!p) throw new TmsError(`Project '${code}' not found. Available projects: ${s.projects.map((x) => x.code).join(', ') || 'none'}.`);
    return p;
  }

  private numericId(code: string, id: number | string): number {
    const raw = String(id).trim();
    const n = Number(raw.toUpperCase().startsWith(`${code.toUpperCase()}-`) ? raw.slice(code.length + 1) : raw);
    if (!Number.isInteger(n)) throw new TmsError(`'${id}' is not a valid id.`);
    return n;
  }

  private counts(s: TmsState, code: string) {
    return {
      cases: s.cases.filter((c) => c.project === code).length,
      suites: s.suites.filter((x) => x.project === code).length,
      runs: s.runs.filter((r) => r.project === code).length,
    };
  }

  private caseCount(s: TmsState, suiteId: number): number {
    return s.cases.filter((c) => c.suite_id === suiteId).length;
  }

  private suitePath(s: TmsState, id: number | null): string {
    const parts: string[] = [];
    let current = s.suites.find((x) => x.id === id);
    while (current) {
      parts.unshift(current.title);
      const parentId = current.parent_id;
      current = parentId === null ? undefined : s.suites.find((x) => x.id === parentId);
    }
    return parts.join('/');
  }

  private projectJson(s: TmsState, p: TmsProject): Record<string, unknown> {
    return { code: p.code, title: p.title, description: p.description ?? '', counts: this.counts(s, p.code) };
  }

  private suiteJson(s: TmsState, x: TmsSuite): Record<string, unknown> {
    return { ...x, path: this.suitePath(s, x.id), cases_count: this.caseCount(s, x.id) };
  }

  private caseJson(s: TmsState, c: TmsCase): Record<string, unknown> {
    return { ...c, suite_path: this.suitePath(s, c.suite_id) };
  }
}

export function resolveSystemValue(field: SystemField, raw: string): string | undefined {
  const values = SYSTEM_FIELDS[field] as Record<number, string>;
  const key = raw.trim().toLowerCase().replaceAll(/[-_]+/g, ' ');
  if (/^\d+$/.test(key)) return values[Number(key)];
  return Object.values(values).find((label) => label === key);
}

/** Field projection: undefined → compact set, ["*"] → everything, else the named fields (plus id). */
function project(row: Record<string, unknown>, fields: string[] | undefined, compact: string[] | undefined): Record<string, unknown> {
  if (fields?.includes('*') || (!fields && !compact)) return row;
  const wanted = new Set(['id', 'code', ...(fields ?? compact ?? [])]);
  return Object.fromEntries(Object.entries(row).filter(([k]) => wanted.has(k)));
}

function nextId(items: Array<{ id: number }>): number {
  return items.reduce((max, x) => Math.max(max, x.id), 0) + 1;
}
