import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { TmsStore, resolveSystemValue } from '../mcp-servers/tms-mock/src/store.ts';
import { REPO_ROOT } from '../mcp-servers/shared/state.ts';

let dir: string;
let store: TmsStore;

const newStore = () =>
  new TmsStore({
    stateFile: join(dir, 'tms.json'),
    seedFile: join(REPO_ROOT, 'mock-data', 'tms', 'seed.json'),
    now: () => new Date('2026-12-01T12:00:00Z'),
  });

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'tms-mock-'));
  store = newStore();
});
afterEach(() => rmSync(dir, { recursive: true, force: true }));

describe('TmsStore (Qase-style)', () => {
  it('returns the project context with the suite tree', () => {
    const ctx = store.projectContext('shopqa');
    expect(ctx.project).toMatchObject({ code: 'SHOPQA', counts: { cases: 6, suites: 4, runs: 0 } });
    expect(ctx.suites.entities.map((s) => s.path)).toEqual(['Account', 'Checkout', 'Checkout/Cart', 'Checkout/Payment']);
    expect(ctx.system_fields.priority).toEqual(['not set', 'high', 'medium', 'low']);
  });

  it('resolves enum values by label, slug or numeric id', () => {
    expect(resolveSystemValue('priority', 'High')).toBe('high');
    expect(resolveSystemValue('priority', '1')).toBe('high');
    expect(resolveSystemValue('automation', 'to-be-automated')).toBe('to be automated');
    expect(resolveSystemValue('severity', 'urgent')).toBeUndefined();
  });

  it('creates nested suites and warns about duplicate titles like Qase allows them', () => {
    const discount = store.createSuite('SHOPQA', { title: 'Discount codes', parent_id: 1 });
    expect(discount).toEqual({ id: 5, path: 'Checkout/Discount codes' });
    expect(store.createSuite('SHOPQA', { title: 'discount codes', parent_id: 1 }).warning).toMatch(/already exists here \(id 5\)/);
    expect(() => store.createSuite('SHOPQA', { title: 'Orphan', parent_id: 99 })).toThrow(/Parent suite 99/);
  });

  it('bulk-creates cases all-or-nothing and returns ids in submission order', () => {
    const suite = store.createSuite('SHOPQA', { title: 'Discount codes', parent_id: 1 });
    const result = store.createCases('SHOPQA', [
      {
        title: 'Percentage code reduces the subtotal',
        suite_id: suite.id,
        priority: 'high',
        severity: 'major',
        behavior: 'positive',
        tags: ['SCRUM-12'],
        steps: [{ action: 'Apply SAVE10 to a €40.00 cart', expected_result: 'Discount line shows −€4.00' }],
      },
      { title: 'Expired code is rejected', suite_id: suite.id, behavior: '3', automation: 'to-be-automated' },
    ]);
    expect(result).toEqual({ ids: [7, 8] });
    expect(store.get('case', 'SHOPQA-8', 'SHOPQA', ['*'])).toMatchObject({ behavior: 'negative', automation: 'to be automated', suite_path: 'Checkout/Discount codes' });

    expect(() =>
      store.createCases('SHOPQA', [
        { title: 'Valid one' },
        { title: 'Bad priority', priority: 'urgent' },
        { title: 'Bad suite', suite_id: 42 },
      ]),
    ).toThrow(/Nothing was created:[\s\S]*'urgent' is not a valid priority[\s\S]*suite 42 not found/);
    expect(store.projectContext('SHOPQA').project.counts.cases).toBe(8);
  });

  it('lists with filters, compact fields, paging and refuses unknown filters', () => {
    const page = store.list('case', { code: 'SHOPQA', limit: 4 });
    expect(page).toMatchObject({ total: 6, count: 4, next_offset: 4 });
    expect(page.items[0]).toMatchObject({ id: 6 }); // newest first
    expect(Object.keys(page.items[0]!)).not.toContain('steps');
    expect(store.list('case', { code: 'SHOPQA', filters: { search: 'quantity' } }).items.map((c) => c.id)).toEqual([3]);
    expect(store.list('case', { code: 'SHOPQA', filters: { suite_id: 2 }, order: 'oldest' }).items.map((c) => c.id)).toEqual([1, 2, 3]);
    expect(store.list('case', { code: 'SHOPQA', filters: { priority: 'high' } }).total).toBe(4);
    expect(() => store.list('case', { code: 'SHOPQA', filters: { tag: 'smoke' } })).toThrow(/Unknown filter\(s\) for case: tag\. Allowed: search, suite_id/);
    expect(() => store.list('case', {})).toThrow(/code \(the project code\) is required/);
  });

  it('updates only the fields passed and refuses empty updates', () => {
    store.updateCase('SHOPQA', 'SHOPQA-6', { status: 'deprecated', tags: ['promotions', 'legacy', 'replaced-by-SCRUM-12'] });
    const updated = newStore().get('case', 6, 'SHOPQA', ['*']);
    expect(updated).toMatchObject({ status: 'deprecated', priority: 'low', updated_at: '2026-12-01T12:00:00.000Z' });
    expect((updated as { steps: unknown[] }).steps).toHaveLength(1);
    expect(() => store.updateCase('SHOPQA', 6, {})).toThrow(/Nothing to change/);
    expect(() => store.updateCase('SHOPQA', 404, { status: 'draft' })).toThrow(/not found/);
  });

  it('creates runs from existing cases only', () => {
    expect(store.createRun('SHOPQA', { title: 'Sprint 42 — SCRUM-12', cases: [1, 3] })).toEqual({ id: 1 });
    expect(() => store.createRun('SHOPQA', { title: 'Bad', cases: [99] })).toThrow(/not found/);
    expect(store.list('run', { code: 'SHOPQA' }).total).toBe(1);
  });

  it('names the available projects when a code is wrong', () => {
    expect(() => store.projectContext('SCRUM')).toThrow(/Available projects: SHOPQA/);
  });
});
