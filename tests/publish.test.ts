// The publisher (scripts/lib/publish.ts) against the real mock servers over an in-memory transport:
// the same tools and the same data path `npm run design:publish` uses, without starting processes.
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js';
import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { parse, stringify } from 'yaml';
import { REPO_ROOT } from '../mcp-servers/shared/state.ts';
import { createJiraServer } from '../mcp-servers/jira-mock/src/server.ts';
import { JiraStore } from '../mcp-servers/jira-mock/src/store.ts';
import { createTmsServer } from '../mcp-servers/tms-mock/src/server.ts';
import { TmsStore } from '../mcp-servers/tms-mock/src/store.ts';
import { approvalProblem, stampApproval, type ApprovableDocument } from '../scripts/lib/approval.ts';
import { toolCaller, type ToolCaller } from '../scripts/lib/mcp-client.ts';
import { applyPublish, checkTicket, planPublish, planText, resultText, writeBack, type PublishOptions, type TicketCheck } from '../scripts/lib/publish.ts';
import { validateDocument, type TestCase } from '../scripts/lib/test-case-file.ts';
import { toTmsCase } from '../scripts/lib/tms-mapping.ts';

const OPTIONS: PublishOptions = { project: 'SHOPQA' };
const SAME: TicketCheck = { state: 'same' };
const EXAMPLE = readFileSync(join(REPO_ROOT, '.github', 'skills', 'cover-story', 'assets', 'example-test-cases.yaml'), 'utf8');
const PUBLISHED = readFileSync(join(REPO_ROOT, 'tests', 'fixtures', 'published-design.yaml'), 'utf8');

let dir: string;
let clock: number;
let tmsStore: TmsStore;
let tmsClient: Client;
let jiraClient: Client;
let tms: ToolCaller;
let jira: ToolCaller;

/** Each call to a store's clock is a minute later, so "changed after" never depends on the machine's speed. */
const tick = () => new Date((clock += 60_000));

async function connect(server: McpServer): Promise<Client> {
  const [clientSide, serverSide] = InMemoryTransport.createLinkedPair();
  await server.connect(serverSide);
  const client = new Client({ name: 'publish-test', version: '0.0.0' });
  await client.connect(clientSide);
  return client;
}

beforeEach(async () => {
  dir = mkdtempSync(join(tmpdir(), 'publish-'));
  clock = Date.parse('2026-12-03T09:00:00Z');
  tmsStore = new TmsStore({ stateFile: join(dir, 'tms.json'), seedFile: join(REPO_ROOT, 'mock-data', 'tms', 'seed.json'), now: tick });
  tmsClient = await connect(createTmsServer(tmsStore));
  jiraClient = await connect(createJiraServer(new JiraStore({ dataDir: join(REPO_ROOT, 'mock-data', 'jira'), stateFile: join(dir, 'jira.json'), now: tick })));
  tms = toolCaller(tmsClient);
  jira = toolCaller(jiraClient);
});
afterEach(async () => {
  await tmsClient.close();
  await jiraClient.close();
  rmSync(dir, { recursive: true, force: true });
});

/** A design file held in memory, approved by a person. */
function approvedFile(yamlText: string, by = 'Marta Hnatiuk') {
  let text = stampApproval(yamlText, by, new Date('2026-12-03T08:00:00Z'));
  return {
    io: { read: () => text, write: (next: string) => { text = next; } },
    get text() { return text; },
    get doc() { return parse(text) as ApprovableDocument; },
  };
}

/** The fixture's SCRUM-12 design as it is before it was ever published: a draft without TMS ids. */
function scrum12Draft(change: (doc: ApprovableDocument) => void = () => undefined): string {
  const doc = parse(PUBLISHED) as ApprovableDocument;
  doc.status = 'draft';
  doc.reviewed_by = null;
  delete doc.approval;
  for (const tc of doc.cases) tc.tms_id = null;
  change(doc);
  return stringify(doc);
}

const totalCases = async () => (await tms('qase_list', { entity: 'case', code: 'SHOPQA', limit: 1 })).total as number;
const tmsCase = (id: string | number) => tms('qase_get', { entity: 'case', code: 'SHOPQA', id, fields: ['*'] });

async function publish(file: ReturnType<typeof approvedFile>, options: Partial<PublishOptions> = {}, ticket: TicketCheck = SAME) {
  const plan = await planPublish(file.doc, tms, ticket, { ...OPTIONS, ...options });
  expect(plan.problems).toEqual([]);
  return { plan, result: await applyPublish(plan, file.doc, tms, file.io) };
}

describe('what stops a publish', () => {
  it('a draft, a typed status and a file changed after its approval are not published', async () => {
    const before = await totalCases();
    const draft = await planPublish(parse(EXAMPLE), tms, SAME, OPTIONS);
    expect(draft.problems).toEqual([expect.stringContaining('the file is a draft: a person approves it first')]);

    const typed = { ...(parse(EXAMPLE) as ApprovableDocument), status: 'reviewed' as const, reviewed_by: 'Marta Hnatiuk' };
    expect((await planPublish(typed, tms, SAME, OPTIONS)).problems).toEqual([expect.stringContaining('nobody approved this file')]);

    const edited = approvedFile(EXAMPLE).doc;
    edited.cases[0]!.steps![0]!.expected += ' And a voucher.';
    const plan = await planPublish(edited, tms, SAME, OPTIONS);
    expect(plan.problems).toEqual([expect.stringContaining('changed after Marta Hnatiuk approved it')]);
    expect(planText(plan)).toContain('**Not published. A person decides:**');
    await expect(applyPublish(plan, edited, tms, approvedFile(EXAMPLE).io)).rejects.toThrow('nothing is published');
    expect(await totalCases()).toBe(before);
  });

  it('a ticket that changed after the design, until a person has looked at the change', async () => {
    const file = approvedFile(scrum12Draft());
    expect(await checkTicket(file.doc, jira)).toEqual({ state: 'same' });

    await jira('addOrEditJiraIssueComment', { issueIdOrKey: 'SCRUM-12', commentBody: 'One more rule: codes do not apply to gift cards.\n\nPlease cover it.' });
    const check = await checkTicket(file.doc, jira);
    expect(check.state).toBe('changed');
    expect(check.note).toContain('after the version this design is based on (2026-11-27T14:03:00Z)');
    expect(check.newComments).toEqual([expect.objectContaining({ firstLine: 'One more rule: codes do not apply to gift cards.' })]);

    const stopped = await planPublish(file.doc, tms, check, OPTIONS);
    expect(stopped.problems).toEqual([expect.stringContaining('--accept-ticket-change')]);
    expect(planText(stopped)).toContain('Comments on SCRUM-12 since the design:');

    const accepted = await planPublish(file.doc, tms, check, { ...OPTIONS, acceptTicketChange: true });
    expect(accepted.problems).toEqual([]);
    expect(accepted.notes).toEqual([expect.stringContaining('Published anyway')]);
  });

  it('says what it could not check when the ticket is out of reach', async () => {
    const doc = approvedFile(scrum12Draft()).doc;
    expect(await checkTicket(doc, undefined, 'the "jira" server is a remote server with its own sign-in')).toMatchObject({
      state: 'unknown', note: expect.stringContaining('check that SCRUM-12 has not changed since 2026-11-27T14:03:00Z'),
    });
    expect(await checkTicket(approvedFile(EXAMPLE).doc, jira)).toMatchObject({ state: 'unknown', note: expect.stringContaining("couldn't read RET-12") });
    const { ticket_updated: _none, ...undated } = doc;
    expect(await checkTicket(undated as ApprovableDocument, jira)).toMatchObject({ state: 'unknown', note: expect.stringContaining('no ticket_updated') });
    // Not knowing is said, and doesn't stop the publish.
    const plan = await planPublish(doc, tms, { state: 'unknown', note: 'could not tell' }, OPTIONS);
    expect(plan).toMatchObject({ problems: [], notes: ['could not tell'] });
  });
});

describe('publishing a new design', () => {
  it('plans no rewrite for a Qase case returned with numeric system fields and tag objects', async () => {
    const file = approvedFile(scrum12Draft((doc) => {
      const first = doc.cases[0]!;
      doc.cases = [first];
      doc.acceptance_criteria = doc.acceptance_criteria.filter((criterion) => first.covers?.includes(criterion.id));
    }));
    await publish(file);
    const fields = [
      ['priority', 1, 'High'], ['severity', 3, 'Major'], ['type', 8, 'Functional'],
      ['behavior', 2, 'Positive'], ['layer', 1, 'E2E'], ['automation', 1, 'To be automated'],
      ['status', 0, 'Actual'],
    ] as const;
    const stored = await tmsCase(file.doc.cases[0]!.tms_id!);
    const qaseRecord = {
      ...stored,
      ...Object.fromEntries(fields.map(([slug, id]) => [slug, id])),
      tags: [...stored.tags, 'tester-added'].map((title) => ({ title })),
    };
    let fieldReads = 0;
    const qase: ToolCaller = async (tool, args) => {
      if (tool === 'qase_get') return qaseRecord;
      if (tool === 'qase_list' && args.entity === 'system_field') {
        fieldReads++;
        return { items: fields.map(([slug, id, title]) => ({ slug, options: [{ id, title }] })), next_offset: null };
      }
      if (tool === 'qase_list' && args.entity === 'case') return { items: [qaseRecord], next_offset: null };
      return tms(tool, args);
    };
    const plan = await planPublish(file.doc, qase, SAME, OPTIONS);
    expect(plan.problems).toEqual([]);
    expect(plan.cases).toMatchObject([{ op: 'unchanged', changes: [] }]);
    expect(fieldReads).toBe(1);
  });

  it('creates the suites and the cases, writes the ids back, and marks the file published', async () => {
    const before = await totalCases();
    const file = approvedFile(EXAMPLE);
    const plan = await planPublish(file.doc, tms, SAME, OPTIONS);
    expect(plan).toMatchObject({ problems: [], missingSuites: ['Orders', 'Returns'], suiteParentId: null });
    expect(plan.suiteId).toBeUndefined();
    expect(plan.cases.map((planned) => planned.op)).toEqual(['create', 'create', 'create', 'create']);
    expect(planText(plan)).toContain('**RET-12 → SHOPQA › Orders/Returns**: 4 to create');
    expect(planText(plan)).toContain('Suites to create: Orders › Returns');
    expect(await totalCases(), 'planning writes nothing').toBe(before);

    const result = await applyPublish(plan, file.doc, tms, file.io);
    expect(result).toMatchObject({ published: true, created: ['RET-12-TC-01', 'RET-12-TC-02', 'RET-12-TC-03', 'RET-12-TC-04'], failed: [] });
    expect(await totalCases()).toBe(before + 4);

    const doc = file.doc;
    expect(doc.status).toBe('published');
    expect(doc.cases.map((tc) => tc.tms_id)).toEqual([7, 8, 9, 10].map((n) => `SHOPQA-${n}`));
    expect(doc.cases.every((tc) => /^2026-12-03T/.test(tc.tms_updated_at ?? ''))).toBe(true);
    expect(validateDocument(doc)).toMatchObject({ errors: [] });
    expect(approvalProblem(doc), 'the approval still covers the published file').toBeUndefined();

    const stored = await tmsCase('SHOPQA-7');
    expect(stored).toMatchObject({ priority: 'high', severity: 'major', automation: 'to be automated', status: 'actual', tags: ['returns', 'smoke', 'RET-12'], suite_path: 'Orders/Returns' });
    expect(stored.description).toContain('Source: RET-12-TC-01, test-design/RET-12/test-cases.yaml (Jira RET-12)');
    expect((await tmsCase('SHOPQA-10')).behavior).toBe('not set');

    expect(result.jiraComment).toContain('Test cases for RET-12 are in the test management system: SHOPQA › Orders/Returns (4 new), reviewed by Marta Hnatiuk.');
    expect(result.jiraComment).toContain('| RET-12-TC-04 | SHOPQA-10 | new |');
    expect(resultText(plan, result)).toContain('is now `published`');
  });

  it('changes nothing in the file but the ids, the timestamps and the status', async () => {
    const file = approvedFile(EXAMPLE);
    const before = file.text.split('\n');
    await publish(file);
    const after = file.text.split('\n');
    expect([...new Set(before.filter((line) => !after.includes(line)))]).toEqual(['status: reviewed', '    tms_id: null']);
    const added = after.filter((line) => !before.includes(line)).map((line) => line.replace(/\d{4}-\d\d-\d\dT[\d:.]+Z/, '<time>'));
    expect([...new Set(added)].sort()).toEqual(['    tms_id: SHOPQA-10', '    tms_id: SHOPQA-7', '    tms_id: SHOPQA-8', '    tms_id: SHOPQA-9', '    tms_updated_at: <time>', 'status: published']);
  });

  it('run twice, it creates nothing twice and writes nothing', async () => {
    const file = approvedFile(EXAMPLE);
    await publish(file);
    const total = await totalCases();
    const stamps = file.doc.cases.map((tc) => tc.tms_updated_at);

    const { plan, result } = await publish(file);
    expect(plan.cases.map((planned) => planned.op)).toEqual(['unchanged', 'unchanged', 'unchanged', 'unchanged']);
    expect(result).toMatchObject({ published: true, created: [], updated: [], unchanged: expect.arrayContaining(['RET-12-TC-01']) });
    expect(await totalCases()).toBe(total);
    expect((await tmsCase('SHOPQA-7')).updated_at).toBe(stamps[0]);
  });

  it('takes over cases that an interrupted attempt created but never wrote back', async () => {
    const file = approvedFile(EXAMPLE);
    const doc = file.doc;
    const orders = await tms('qase_suite_create', { code: 'SHOPQA', title: 'Orders' });
    const returns = await tms('qase_suite_create', { code: 'SHOPQA', title: 'Returns', parent_id: orders.id });
    await tms('qase_case_bulk_create', { code: 'SHOPQA', cases: doc.cases.map((tc) => toTmsCase(doc, tc, returns.id)) });
    await tms('qase_case_update', { code: 'SHOPQA', id: 8, title: 'A title somebody typed over' });
    const total = await totalCases();

    const { plan, result } = await publish(file);
    expect(plan.cases.map((planned) => `${planned.op} ${planned.tmsNumber}`)).toEqual(['unchanged 7', 'adopt 8', 'unchanged 9', 'unchanged 10']);
    expect(result).toMatchObject({ published: true, created: [], adopted: ['RET-12-TC-02'] });
    expect(await totalCases()).toBe(total);
    expect(file.doc.cases.map((tc) => tc.tms_id)).toEqual(['SHOPQA-7', 'SHOPQA-8', 'SHOPQA-9', 'SHOPQA-10']);
    expect((await tmsCase(8)).title).toBe(doc.cases[1]!.title);
  });

  it('points out a case with the same title that it did not write, and leaves it alone', async () => {
    const file = approvedFile(EXAMPLE);
    const orders = await tms('qase_suite_create', { code: 'SHOPQA', title: 'Orders' });
    const returns = await tms('qase_suite_create', { code: 'SHOPQA', title: 'Returns', parent_id: orders.id });
    const twin = await tms('qase_case_create', { code: 'SHOPQA', title: file.doc.cases[0]!.title, suite_id: returns.id });
    const { plan, result } = await publish(file);
    expect(plan.overlaps).toEqual([{ tmsId: `SHOPQA-${twin.id}`, title: file.doc.cases[0]!.title, why: 'same title as RET-12-TC-01, which is created as a new case' }]);
    expect(result.created).toHaveLength(4);
    expect(resultText(plan, result)).toContain('May overlap, not touched:');
  });

  it('refuses to treat somebody else\'s case as its own because a new case carries its id', async () => {
    // SHOPQA-3 is a cart case from the seed. A tms_id on a new case is outside the approval, so a slip
    // of one digit, or a model filling the field in, must not overwrite it.
    const before = await tmsCase(3);
    const doc = parse(EXAMPLE) as ApprovableDocument;
    doc.cases[0]!.tms_id = 'SHOPQA-3';
    const file = approvedFile(stringify(doc));
    const plan = await planPublish(file.doc, tms, SAME, OPTIONS);
    expect(plan.problems).toEqual([expect.stringContaining(`RET-12-TC-01: its tms_id names SHOPQA-3 ("${before.title}"), which this file didn't create`)]);
    await expect(applyPublish(plan, file.doc, tms, file.io)).rejects.toThrow('nothing is published');
    expect(await tmsCase(3)).toEqual(before);
  });

  it('carries on after a failed write, and leaves the file reviewed so the next run finishes the job', async () => {
    const file = approvedFile(EXAMPLE);
    await publish(file);
    // The design changes two cases and is approved again.
    const changed = file.doc;
    changed.status = 'draft';
    changed.cases[0]!.title += ' (30 days)';
    changed.cases[1]!.title += ' (after day 30)';
    const second = approvedFile(stringify(changed));

    const flaky: ToolCaller = (tool, args) => (tool === 'qase_case_update' && args.id === 7 ? Promise.reject(new Error('qase_case_update: 503 from the TMS')) : tms(tool, args));
    const plan = await planPublish(second.doc, flaky, SAME, OPTIONS);
    expect(plan.cases.map((planned) => planned.op)).toEqual(['update', 'update', 'unchanged', 'unchanged']);
    const result = await applyPublish(plan, second.doc, flaky, second.io);
    expect(result).toMatchObject({ published: false, updated: ['RET-12-TC-02'], failed: [{ id: 'RET-12-TC-01', error: 'qase_case_update: 503 from the TMS' }] });
    expect(second.doc.status).toBe('reviewed');
    expect(resultText(plan, result)).toContain('Not everything landed');

    const retry = await publish(second);
    expect(retry.plan.cases.map((planned) => planned.op)).toEqual(['update', 'unchanged', 'unchanged', 'unchanged']);
    expect(retry.result.published).toBe(true);
    expect(second.doc.status).toBe('published');
  });
});

describe('assumptions', () => {
  const withAssumption = (doc: ApprovableDocument) => {
    doc.cases[2]!.assumptions = ['Shipping is a flat €4.99 (open question 2)', 'The discount is rounded half-up before it is shown (open question 9)'];
  };

  it('reach the TMS labelled as assumptions, and leave it again when they are answered', async () => {
    const file = approvedFile(scrum12Draft(withAssumption));
    await publish(file);
    const id = file.doc.cases[2]!.tms_id!;
    const published = await tmsCase(id);
    expect(published.description.split('\n').slice(-3)).toEqual([
      expect.stringMatching(/^Source: SCRUM-12-TC-03,/),
      'Assumed, not in SCRUM-12: Shipping is a flat €4.99 (open question 2)',
      'Assumed, not in SCRUM-12: The discount is rounded half-up before it is shown (open question 9)',
    ]);
    expect(published.tags).toContain('has-assumptions');
    expect((await tmsCase(file.doc.cases[0]!.tms_id!)).tags).not.toContain('has-assumptions');

    // A tester adds a note and a tag of their own; then the PO answers one question.
    await tms('qase_case_update', { code: 'SHOPQA', id, description: `${published.description}\nSee also the pricing spreadsheet.`, tags: [...published.tags, 'pricing'] });
    const answered = file.doc;
    answered.status = 'draft';
    answered.cases[2]!.assumptions = ['The discount is rounded half-up before it is shown (open question 9)'];
    const second = approvedFile(stringify(answered));
    const stopped = await planPublish(second.doc, tms, SAME, OPTIONS);
    expect(stopped.problems).toEqual([expect.stringContaining(`${id} was changed in the TMS`)]);

    const { plan } = await publish(second, { overwriteTmsChanges: true });
    expect(plan.cases[2]).toMatchObject({ op: 'update', changes: ['description'] });
    const updated = await tmsCase(id);
    expect(updated.description).toContain('Assumed, not in SCRUM-12: The discount is rounded half-up');
    expect(updated.description).not.toContain('flat €4.99');
    expect(updated.description).toContain('See also the pricing spreadsheet.');
    expect(updated.tags).toEqual(expect.arrayContaining(['has-assumptions', 'pricing', 'SCRUM-12']));

    // The last question is answered: the label and the tag go, the tester's tag stays.
    const done = second.doc;
    done.status = 'draft';
    delete done.cases[2]!.assumptions;
    const third = approvedFile(stringify(done));
    await publish(third);
    const clean = await tmsCase(id);
    expect(clean.description).not.toContain('Assumed, not in');
    expect(clean.tags).toContain('pricing');
    expect(clean.tags).not.toContain('has-assumptions');
  });
});

describe('publishing a follow-up story', () => {
  /** Publishes the fixture into the fresh mock TMS the way the publisher would have: SHOPQA-7 … SHOPQA-10. */
  function loadPublished() {
    const doc = parse(PUBLISHED) as ApprovableDocument;
    let parentId: number | null = null;
    for (const segment of doc.suite.split('/')) {
      const existing = tmsStore.projectContext('SHOPQA').suites.entities.find((s) => s.parent_id === parentId && s.title === segment);
      parentId = existing ? existing.id : tmsStore.createSuite('SHOPQA', { title: segment, parent_id: parentId }).id;
    }
    const { ids } = tmsStore.createCases('SHOPQA', doc.cases.map((tc) => toTmsCase(doc, tc, parentId!)));
    expect(ids.map((id) => `SHOPQA-${id}`)).toEqual(doc.cases.map((tc) => tc.tms_id));
  }

  /** SCRUM-17 changes how SCRUM-12's published cases behave: two new cases, two updates, one retirement, one kept. */
  async function followUp(change: (cases: TestCase[]) => void = () => undefined): Promise<string> {
    loadPublished();
    const published = (parse(PUBLISHED) as ApprovableDocument).cases;
    const remove = published.find((tc) => tc.tms_id === 'SHOPQA-8')!;
    const a11y = published.find((tc) => tc.tms_id === 'SHOPQA-9')!;
    const seen = async (id: string) => (await tmsCase(id)).updated_at as string;
    const cases: TestCase[] = [
      {
        id: 'SCRUM-17-TC-01', title: 'A code below its minimum after a cart change stays applied but inactive',
        type: 'functional', behavior: 'positive', priority: 'critical', technique: 'state-transition', covers: ['AC-1'], tms_id: null,
        steps: [{ action: 'Remove items so the subtotal is €15.00', expected: 'The discount line shows "SAVE10 — Add €5.00 more to use this code."' }],
      },
      {
        id: 'SCRUM-17-TC-02', title: 'An inactive code applies again by itself once the subtotal reaches its minimum',
        type: 'functional', behavior: 'mixed', priority: 'critical', technique: 'boundary-value-analysis', covers: ['AC-2'], tms_id: null,
        steps: [{ action: 'Raise the subtotal to €20.00', expected: 'The discount line shows "SAVE10 −€2.00" without a page reload' }],
      },
      {
        ...remove, id: 'SCRUM-17-TC-03', action: 'update', covers: ['AC-3'], reason: 'Remove now also has to work on an inactive code', tms_updated_at: await seen('SHOPQA-8'),
        steps: [...remove.steps!, { action: 'Make SAVE10 inactive, then select Remove', expected: 'The discount line disappears' }],
      },
      {
        ...a11y, id: 'SCRUM-17-TC-04', action: 'update', covers: ['AC-4'], reason: 'The new inactive notice must be announced too', tms_updated_at: await seen('SHOPQA-9'),
        steps: [...a11y.steps!, { action: 'Make SAVE10 inactive by removing items', expected: 'The screen reader announces "SAVE10 — Add €5.00 more to use this code."' }],
      },
      { id: 'SCRUM-17-TC-05', title: 'A code that no longer qualifies is removed with a notice', action: 'retire', tms_id: 'SHOPQA-10', tms_updated_at: await seen('SHOPQA-10'), reason: 'SCRUM-17 replaces the automatic removal with an inactive code' },
      { id: 'SCRUM-17-TC-06', title: 'Remove takes the code off the order', action: 'keep', tms_id: 'SHOPQA-7', covers: ['AC-3'] },
    ];
    change(cases);
    return stringify({
      ticket: 'SCRUM-17', title: 'Keep a discount code when the cart drops below its minimum', status: 'draft', suite: 'Checkout/Discount codes', reviewed_by: null,
      acceptance_criteria: [
        { id: 'AC-1', text: 'A code that no longer meets its minimum after a cart change stays applied but inactive.' },
        { id: 'AC-2', text: 'The discount comes back automatically when the subtotal reaches the minimum again.' },
        { id: 'AC-3', text: 'An inactive code can be removed with Remove.' },
        { id: 'AC-4', text: 'The inactive notice is announced to screen readers.' },
      ],
      cases,
    });
  }

  it('creates, updates, retires and keeps, and a second run finds nothing left to do', async () => {
    const file = approvedFile(await followUp());
    const before = await totalCases();
    const { plan, result } = await publish(file);
    expect(plan.cases.map((planned) => planned.op)).toEqual(['create', 'create', 'update', 'update', 'retire', 'keep']);
    expect(plan.missingSuites).toEqual([]);
    expect(planText(plan)).toContain('2 to create, 2 to update, 1 to retire, 1 kept as they are');
    // Both updates repeat every step the TMS case has, so only the retirement takes checks out of the TMS.
    expect(plan.cases.map((planned) => planned.leaving?.length ?? 0)).toEqual([0, 0, 0, 0, 2, 0]);
    expect(planText(plan)).toContain('Steps that leave the TMS. Each should be something SCRUM-17 removes');
    expect(planText(plan)).toContain('- SHOPQA-10, retired by SCRUM-17-TC-05:\n  - Change the quantity of the €10.00 item to 2 → SAVE10 stays applied and the discount line updates to "SAVE10 −€3.50"');
    expect(planText(plan)).not.toContain('SHOPQA-8, updated by');
    expect(result).toMatchObject({ published: true, created: ['SCRUM-17-TC-01', 'SCRUM-17-TC-02'], updated: ['SCRUM-17-TC-03', 'SCRUM-17-TC-04'], retired: ['SCRUM-17-TC-05'], kept: ['SCRUM-17-TC-06'] });
    expect(await totalCases()).toBe(before + 2);

    const remove = await tmsCase('SHOPQA-8');
    expect(remove.steps).toHaveLength(3);
    expect(remove.description).toContain('Source: SCRUM-12-TC-02');
    expect(remove.description).toContain('Updated for SCRUM-17: Remove now also has to work on an inactive code (SCRUM-17-TC-03)');
    expect(remove.tags).toEqual(['discount-code', 'smoke', 'SCRUM-12', 'SCRUM-17']);
    expect((await tmsCase('SHOPQA-9')).tags).toEqual(['discount-code', 'accessibility', 'SCRUM-12', 'SCRUM-17']);
    const retired = await tmsCase('SHOPQA-10');
    expect(retired.status).toBe('deprecated');
    expect(retired.description).toContain('Retired for SCRUM-17: SCRUM-17 replaces the automatic removal with an inactive code (SCRUM-17-TC-05)');
    expect((await tmsCase('SHOPQA-7')).tags).not.toContain('SCRUM-17');

    expect(file.doc.status).toBe('published');
    expect(approvalProblem(file.doc)).toBeUndefined();
    expect(result.jiraComment).toContain('(2 new, 2 updated, 1 retired, 1 kept)');

    const again = await publish(file);
    expect(again.plan.cases.map((planned) => planned.op)).toEqual(['unchanged', 'unchanged', 'unchanged', 'unchanged', 'retired', 'keep']);
    expect(await totalCases()).toBe(before + 2);
    expect((await tmsCase('SHOPQA-8')).description.match(/Updated for SCRUM-17/g)).toHaveLength(1);
  });

  it('lists the steps an update takes out of the TMS, and not the ones it repeats or its own', async () => {
    // What a model did on 2026-12-03: it updated SHOPQA-8 for the new behaviour and left out the step that
    // applies the code, which the ticket never touched. Two reviews of that file said nothing about it.
    const file = approvedFile(await followUp((cases) => {
      const update = cases.find((tc) => tc.id === 'SCRUM-17-TC-03')!;
      update.steps = [update.steps![1]!, { action: 'Make SAVE10 inactive, then select Remove', expected: 'The discount line disappears' }];
    }));
    const plan = await planPublish(file.doc, tms, SAME, OPTIONS);
    const update = plan.cases.find((planned) => planned.id === 'SCRUM-17-TC-03')!;
    expect(update.op).toBe('update');
    expect(update.leaving).toEqual([
      { action: 'Apply SAVE10', expected: 'A discount line "SAVE10 −€4.00" appears and the order total drops by €4.00 without a page reload' },
    ]);
    expect(planText(plan)).toContain('- SHOPQA-8, updated by SCRUM-17-TC-03:\n  - Apply SAVE10 → A discount line "SAVE10 −€4.00" appears');
    // The other update still repeats all of its case's steps.
    expect(planText(plan)).not.toContain('SHOPQA-9, updated by');

    // A file that publishes its own case a second time replaces its own steps: nothing of anyone else's goes.
    const published = approvedFile(scrum12Draft());
    await publish(published);
    const edited = parse(stringify(published.doc)) as ApprovableDocument;
    edited.cases[0]!.steps = [{ action: 'A different first step', expected: 'A different result' }];
    edited.status = 'draft';
    const again = await planPublish(approvedFile(stringify(edited)).doc, tms, SAME, OPTIONS);
    expect(again.cases[0]).toMatchObject({ op: 'update' });
    expect(again.cases[0]!.leaving).toBeUndefined();
    expect(planText(again)).not.toContain('Steps that leave the TMS');
  });

  it('stops before overwriting a case a tester changed after the design read it', async () => {
    const file = approvedFile(await followUp());
    await tms('qase_case_update', { code: 'SHOPQA', id: 'SHOPQA-8', preconditions: '- The shopper is signed in (added by a tester)' });
    const plan = await planPublish(file.doc, tms, SAME, OPTIONS);
    expect(plan.problems).toEqual([expect.stringMatching(/^SCRUM-17-TC-03: SHOPQA-8 was changed in the TMS on .*, after this file last saw it .*--overwrite-tms-changes$/)]);

    const forced = await planPublish(file.doc, tms, SAME, { ...OPTIONS, overwriteTmsChanges: true });
    expect(forced.problems).toEqual([]);
    expect(forced.notes).toEqual([expect.stringContaining('Overwritten: the change was looked at.')]);
  });

  it('says so when the file cannot tell, and stops when the design is out of date', async () => {
    const undated = approvedFile(await followUp((cases) => { delete cases[2]!.tms_updated_at; }));
    const plan = await planPublish(undated.doc, tms, SAME, OPTIONS);
    expect(plan.problems).toEqual([]);
    expect(plan.notes).toEqual([expect.stringContaining("SCRUM-17-TC-03: the file has no tms_updated_at for SHOPQA-8")]);

    await tms('qase_case_update', { code: 'SHOPQA', id: 'SHOPQA-10', status: 'deprecated' });
    await tms('qase_case_update', { code: 'SHOPQA', id: 'SHOPQA-7', status: 'deprecated' });
    const stale = await planPublish(undated.doc, tms, SAME, OPTIONS);
    expect(stale.problems).toEqual([
      expect.stringContaining('SCRUM-17-TC-05: SHOPQA-10 is already deprecated in the TMS, and not for this ticket'),
      expect.stringContaining('SCRUM-17-TC-06: keeps SHOPQA-7, which is deprecated in the TMS'),
    ]);

    const gone = approvedFile(stringify({ ...undated.doc, status: 'draft', cases: undated.doc.cases.map((tc) => (tc.id.endsWith('-03') ? { ...tc, tms_id: 'SHOPQA-999' } : tc)) }));
    expect((await planPublish(gone.doc, tms, SAME, OPTIONS)).problems[0]).toContain("SCRUM-17-TC-03: SHOPQA-999 can't be read from the TMS");
  });

  it('after publishing, the comment it posts on the ticket is not taken for a changed requirement', async () => {
    const file = approvedFile(scrum12Draft());
    const { result } = await publish(file, {}, await checkTicket(file.doc, jira));
    await jira('addOrEditJiraIssueComment', { issueIdOrKey: 'SCRUM-12', commentBody: result.jiraComment });
    expect(await checkTicket(file.doc, jira)).toEqual({ state: 'same' });
    await jira('addOrEditJiraIssueComment', { issueIdOrKey: 'SCRUM-12', commentBody: 'Shipping is €3.99 from January.' });
    expect(await checkTicket(file.doc, jira)).toMatchObject({ state: 'changed', newComments: [expect.objectContaining({ firstLine: 'Shipping is €3.99 from January.' })] });
  });
});

describe('writing back into the YAML', () => {
  it('adds a missing tms_id next to the automation field and ignores cases it does not know', () => {
    const text = 'ticket: X-1\ncases:\n  - id: X-1-TC-01\n    title: One # stays\n    automation: candidate\n    tags: [a, b]\n';
    const written = writeBack(text, { cases: { 'X-1-TC-01': { tms_id: 'SHOPQA-3', tms_updated_at: '2026-12-03T09:00:00.000Z' }, 'X-1-TC-99': { tms_id: 'SHOPQA-4' } } });
    expect(written).toBe('ticket: X-1\ncases:\n  - id: X-1-TC-01\n    title: One # stays\n    automation: candidate\n    tms_id: SHOPQA-3\n    tms_updated_at: 2026-12-03T09:00:00.000Z\n    tags: [a, b]\n');
  });
});
