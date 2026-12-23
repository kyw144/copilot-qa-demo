// The approval stamp: what it covers, what it ignores, and that stamping leaves the file as it was.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { parse } from 'yaml';
import { approvalOf, approvalProblem, contentHash, stampApproval, type ApprovableDocument } from '../scripts/lib/approval.ts';
import { REPO_ROOT } from '../scripts/lib/test-case-file.ts';

const exampleText = readFileSync(join(REPO_ROOT, '.github', 'skills', 'cover-story', 'assets', 'example-test-cases.yaml'), 'utf8');
const example = () => parse(exampleText) as ApprovableDocument;
const NOW = new Date('2026-12-03T10:15:30.123Z');

function approved(by = 'Olena Kravets'): ApprovableDocument {
  const doc = example();
  return { ...doc, ...approvalOf(doc, by, NOW) };
}

describe('approval stamp', () => {
  it('a draft needs no approval, and a stale stamp on a draft is ignored', () => {
    expect(approvalProblem(example())).toBeUndefined();
    expect(approvalProblem({ ...approved(), status: 'draft' })).toBeUndefined();
  });

  it('typing status: reviewed into the file approves nothing', () => {
    const typed = { ...example(), status: 'reviewed' as const, reviewed_by: 'Olena Kravets' };
    expect(approvalProblem(typed)).toContain('nobody approved this file');
    expect(approvalProblem({ ...typed, approval: { at: '2026-12-03T10:15:30Z' } })).toContain('nobody approved this file');
    expect(approvalProblem({ ...typed, approval: { at: '2026-12-03T10:15:30Z', hash: 'sha256:0000' } })).toContain('changed after Olena Kravets approved it on 2026-12-03');
  });

  it('an approved file is valid, also after publishing wrote status and the ids of new cases', () => {
    const doc = approved();
    expect(doc.approval).toEqual({ at: '2026-12-03T10:15:30Z', hash: expect.stringMatching(/^sha256:[0-9a-f]{64}$/) });
    expect(approvalProblem(doc)).toBeUndefined();
    const published = { ...doc, status: 'published' as const, cases: doc.cases.map((tc, i) => ({ ...tc, tms_id: `SHOPQA-${30 + i}` })) };
    expect(approvalProblem(published)).toBeUndefined();
  });

  it('any change to what was reviewed breaks the approval', () => {
    const changes: Array<[string, (doc: ApprovableDocument) => void]> = [
      ['an expected result', (d) => { d.cases[0]!.steps![0]!.expected += ' and a confirmation e-mail'; }],
      ['a removed case', (d) => { d.cases.pop(); }],
      ['the suite', (d) => { d.suite = 'Somewhere/Else'; }],
      ['a criterion', (d) => { d.acceptance_criteria[0]!.text += ' (within 30 days)'; }],
      ['the name of the approver', (d) => { d.reviewed_by = 'Somebody Else'; }],
      ['the ticket version the design is based on', (d) => { d.ticket_updated = '2027-01-01T00:00:00Z'; }],
      ['a field this code has never heard of', (d) => { (d as unknown as Record<string, unknown>).open_questions = ['Is a refund to a gift card possible?']; }],
    ];
    for (const [what, change] of changes) {
      const doc = structuredClone(approved());
      change(doc);
      expect(approvalProblem(doc), what).toContain('changed after');
    }
  });

  it('the id of an existing case is part of what was approved', () => {
    const doc = example();
    doc.cases[0] = { ...doc.cases[0]!, action: 'update', tms_id: 'SHOPQA-12', reason: 'The return window changed to 30 days.' };
    const stamped = { ...doc, ...approvalOf(doc, 'Olena Kravets', NOW) };
    expect(approvalProblem(stamped)).toBeUndefined();
    stamped.cases[0] = { ...stamped.cases[0]!, tms_id: 'SHOPQA-13' };
    expect(approvalProblem(stamped)).toContain('changed after');
  });

  it('does not depend on key order or layout of the YAML', () => {
    const doc = example();
    const reordered = Object.fromEntries(Object.entries(doc).reverse()) as unknown as ApprovableDocument;
    reordered.cases = doc.cases.map((tc) => Object.fromEntries(Object.entries(tc).reverse())) as unknown as ApprovableDocument['cases'];
    expect(contentHash(reordered)).toBe(contentHash(doc));
  });

  it('needs a name', () => {
    expect(() => approvalOf(example(), '  ')).toThrow('needs the name');
  });
});

describe('stamping a file', () => {
  it('changes status, reviewed_by and approval, and nothing else', () => {
    const stamped = stampApproval(exampleText, 'Olena Kravets', NOW);
    const before = exampleText.split(/\r?\n/);
    const after = stamped.split(/\r?\n/);
    const added = after.filter((line) => !before.includes(line));
    const removed = before.filter((line) => !after.includes(line));
    expect(added.map((l) => l.replace(/sha256:[0-9a-f]{64}/, 'sha256:…'))).toEqual([
      'status: reviewed',
      'reviewed_by: Olena Kravets',
      'approval:',
      '  at: 2026-12-03T10:15:30Z',
      '  hash: sha256:…',
    ]);
    expect(removed).toEqual(['status: draft', 'reviewed_by: null']);
    expect(after.indexOf('approval:')).toBe(after.indexOf('reviewed_by: Olena Kravets') + 1);
    expect(stamped.startsWith('# yaml-language-server')).toBe(true);

    const doc = parse(stamped) as ApprovableDocument;
    expect(approvalProblem(doc)).toBeUndefined();
  });

  it('approving again replaces the stamp', () => {
    const first = stampApproval(exampleText, 'Olena Kravets', NOW);
    const edited = first.replace('status: reviewed', 'status: draft').replace(/suite: .*/, 'suite: Orders/Returns v2');
    const second = stampApproval(edited, 'Reviewer', new Date('2026-12-04T08:00:00Z'));
    const doc = parse(second) as ApprovableDocument;
    expect(second.match(/^approval:/gm)).toHaveLength(1);
    expect(doc.reviewed_by).toBe('Reviewer');
    expect(doc.approval!.at).toBe('2026-12-04T08:00:00Z');
    expect(approvalProblem(doc)).toBeUndefined();
  });

  it('refuses a file that is not YAML', () => {
    expect(() => stampApproval('cases: [unclosed', 'Olena Kravets')).toThrow('cannot parse YAML');
  });
});
