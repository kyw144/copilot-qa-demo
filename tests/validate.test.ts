import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';
import { parse, stringify } from 'yaml';
import { approvalOf } from '../scripts/lib/approval.ts';
import { REPO_ROOT, validateDocument, validateFile, type TestCaseDocument } from '../scripts/lib/test-case-file.ts';

const EXAMPLE = join(REPO_ROOT, '.github', 'skills', 'cover-story', 'assets', 'example-test-cases.yaml');
const example = (): TestCaseDocument => parse(readFileSync(EXAMPLE, 'utf8'));

describe('test-case validation', () => {
  it('accepts the example shipped with the skill', () => {
    expect(validateFile(EXAMPLE)).toMatchObject({ errors: [], warnings: [] });
  });

  it('reports schema violations with their location', () => {
    const doc = example() as any;
    doc.cases[0].priority = 'urgent';
    delete doc.cases[1].steps;
    const { errors } = validateDocument(doc);
    expect(errors.some((e) => e.startsWith('/cases/0/priority') && e.includes('allowed: critical, high, medium, low'))).toBe(true);
    expect(errors.some((e) => e.includes("must have required property 'steps'"))).toBe(true);
  });

  it('finds uncovered criteria and references to unknown criteria', () => {
    const doc = example();
    doc.acceptance_criteria.push({ id: 'AC-9', text: 'A criterion nobody tests' });
    doc.cases[0]!.covers = ['AC-1', 'AC-42'];
    const { errors } = validateDocument(doc);
    expect(errors).toContain('AC-9 is not covered by any case (add a case or set not_covered_reason)');
    expect(errors).toContain('RET-12-TC-01: covers AC-42, which is not listed in acceptance_criteria');
  });

  it('allows a criterion to be left uncovered on purpose', () => {
    const doc = example();
    doc.acceptance_criteria.push({ id: 'AC-9', text: 'Load test', not_covered_reason: 'needs the performance environment' });
    expect(validateDocument(doc).errors).toEqual([]);
  });

  it('takes a file for reviewed only with the approval of a person, and only as it was approved', () => {
    const doc = example();
    // Typing the fields, as a model or a person in a hurry would, approves nothing.
    doc.status = 'reviewed';
    expect(validateDocument(doc).errors).toEqual([expect.stringContaining('nobody approved this file')]);
    doc.reviewed_by = 'Marta Hnatiuk';
    expect(validateDocument(doc).errors).toEqual([expect.stringContaining('npm run design:approve -- RET-12')]);

    Object.assign(doc, approvalOf(example(), 'Marta Hnatiuk'));
    expect(validateDocument(doc).errors).toEqual([]);
    doc.cases[0]!.steps![0]!.expected += ' Twice.';
    expect(validateDocument(doc).errors).toEqual([expect.stringContaining('the file changed after Marta Hnatiuk approved it')]);
    // Back to draft, the file is valid again and waits for a new approval.
    doc.status = 'draft';
    expect(validateDocument(doc).errors).toEqual([]);
  });

  it('needs the TMS ids once published', () => {
    const doc = { ...example(), ...approvalOf(example(), 'Marta Hnatiuk'), status: 'published' as const };
    expect(validateDocument(doc).errors).toContain("RET-12-TC-01: status is 'published' but tms_id is missing");
  });

  it('rejects an approval stamp that is not one', () => {
    const doc = { ...example(), approval: { at: 'yesterday', hash: 'abc' } };
    const { errors } = validateDocument(doc);
    expect(errors.some((e) => e.startsWith('/approval/at'))).toBe(true);
    expect(errors.some((e) => e.startsWith('/approval/hash'))).toBe(true);
  });

  it('asks a draft for what later checks need: the ticket version, and the version of each existing case', () => {
    const doc = example();
    delete doc.ticket_updated;
    doc.cases[0] = { ...doc.cases[0]!, action: 'update', tms_id: 'SHOPQA-21', reason: 'RET-12 moves the refund window to 30 days' };
    const { errors, warnings } = validateDocument(doc);
    expect(errors).toEqual([]);
    expect(warnings).toEqual([
      expect.stringContaining('no ticket_updated'),
      expect.stringContaining("RET-12-TC-01: no tms_updated_at — copy 'updated_at' from SHOPQA-21"),
    ]);
    doc.status = 'reviewed';
    expect(validateDocument(doc).warnings, 'nothing to nag about once it is approved').toEqual([]);
  });

  describe('assumptions', () => {
    const dir = mkdtempSync(join(tmpdir(), 'validate-'));
    const file = join(dir, 'test-cases.yaml');
    const ANALYSIS = '## Open questions\n\n1. What does a return cost? The cases assume it is free. *(affects RET-12-TC-02)*\n\n## Assumptions\n\n- Returns are free. *(see open question 1)*\n';
    afterAll(() => rmSync(dir, { recursive: true, force: true }));

    it('are short lines on a case', () => {
      const doc = example();
      doc.cases[0]!.assumptions = ['Returns are free of charge (open question 1)'];
      expect(validateDocument(doc)).toMatchObject({ errors: [], warnings: [] });
      doc.cases[0]!.assumptions = ['free'];
      expect(validateDocument(doc).errors).toEqual(['/cases/0/assumptions/0: must NOT have fewer than 10 characters']);
    });

    it('of the analysis have to show up in the cases they are behind', () => {
      const doc = example();
      for (const tc of doc.cases) delete tc.assumptions;
      writeFileSync(file, stringify(doc), 'utf8');
      expect(validateFile(file).warnings, 'no analysis, nothing to compare').toEqual([]);

      writeFileSync(join(dir, 'analysis.md'), ANALYSIS, 'utf8');
      expect(validateFile(file).warnings).toEqual([expect.stringContaining('the analysis lists 1 assumption(s), and no case says which of them it rests on')]);

      doc.cases[0]!.assumptions = ['The label is a DHL label (open question 2)'];
      writeFileSync(file, stringify(doc), 'utf8');
      expect(validateFile(file).warnings).toEqual([expect.stringContaining('RET-12-TC-02: the analysis has an assumption behind this case (open question 1)')]);

      doc.cases[1]!.assumptions = ['Returns are free of charge (open question 1)'];
      writeFileSync(file, stringify(doc), 'utf8');
      expect(validateFile(file)).toMatchObject({ errors: [], warnings: [] });
    });
  });

  it('warns when a file has more cases than acceptance criteria', () => {
    const doc = example();
    expect(validateDocument(doc).warnings).toEqual([]);
    doc.cases.push({ ...doc.cases[0]!, id: 'RET-12-TC-05', title: 'Day 29 after delivery also gets a full refund' });
    const { errors, warnings } = validateDocument(doc);
    expect(errors).toEqual([]);
    expect(warnings).toContain(
      '5 cases for 4 acceptance criteria — write at most one case per criterion and make boundary and partition values steps of that case',
    );
  });

  it('warns when an end-to-end case is a lookup of one or two steps, not a journey', () => {
    const doc = example();
    const journey = doc.cases[0]!;
    expect(journey.layer).toBe('e2e');
    journey.steps = journey.steps!.slice(1, 3);
    const { warnings } = validateDocument(doc);
    expect(warnings.some((w) => w.startsWith('RET-12-TC-01: 2 step(s) — an e2e case is a journey'))).toBe(true);
    // API and unit cases may be short: a request and its answer is a whole test.
    expect(warnings.some((w) => w.startsWith('RET-12-TC-04'))).toBe(false);
  });

  it('counts mixed cases as checking invalid values', () => {
    const doc = example();
    for (const tc of doc.cases) tc.behavior = 'positive';
    expect(validateDocument(doc).warnings.some((w) => w.startsWith('no invalid-value steps'))).toBe(true);
    doc.cases[3]!.behavior = 'mixed';
    expect(validateDocument(doc).warnings).toEqual([]);
  });

  describe('follow-up stories: cases that update, retire or keep existing TMS cases', () => {
    const followUp = () => {
      const doc = example();
      doc.cases[0]!.action = 'update';
      doc.cases[0]!.tms_id = 'SHOPQA-21';
      doc.cases[0]!.reason = 'RET-12 moves the refund window to 30 days after delivery';
      doc.cases[0]!.tms_updated_at = '2026-09-30T08:15:00Z';
      doc.cases.push({ id: 'RET-12-TC-05', title: 'Returns are refused after 14 days', action: 'retire', tms_id: 'SHOPQA-22', tms_updated_at: '2026-09-30T08:15:00Z', reason: 'The 14-day rule is gone' });
      doc.cases.push({ id: 'RET-12-TC-06', title: 'Return label is emailed', action: 'keep', tms_id: 'SHOPQA-23', covers: ['AC-1'] });
      return doc;
    };

    it('accepts update, retire and keep entries, and retired or kept cases need no steps', () => {
      expect(validateDocument(followUp())).toMatchObject({ errors: [], warnings: [] });
    });

    it('needs the existing case and a reason, and says so once', () => {
      const doc = followUp();
      delete doc.cases[0]!.reason;
      doc.cases[4]!.tms_id = null;
      delete doc.cases[5]!.covers;
      const { errors } = validateDocument(doc);
      expect(errors).toContain("/cases/0: must have required property 'reason'");
      expect(errors).toContain('/cases/4/tms_id: must be string,integer');
      expect(errors).toContain("/cases/5: must have required property 'covers'");
      expect(errors.some((e) => e.includes('"then"'))).toBe(false);
    });

    it('lets a new case without steps fail as before', () => {
      const doc = followUp();
      delete doc.cases[1]!.steps;
      expect(validateDocument(doc).errors).toContain("/cases/1: must have required property 'steps'");
    });

    it('does not count retired cases as coverage or kept ones against the budget', () => {
      const doc = followUp();
      doc.cases = doc.cases.filter((tc) => tc.id !== 'RET-12-TC-04');
      expect(validateDocument(doc).errors).toEqual(['AC-4 is not covered by any case (add a case or set not_covered_reason)']);
      expect(validateDocument(followUp()).warnings).toEqual([]); // 4 written cases, 4 criteria, 2 more entries
    });

    it('rejects a retired case that claims coverage or steps', () => {
      const doc = followUp();
      doc.cases[4]!.covers = ['AC-4'];
      expect(validateDocument(doc).errors).toContain("RET-12-TC-05: a retired case covers nothing and has no steps — remove 'covers' and 'steps'");
    });

    it('rejects two entries for the same TMS case, however its id is written', () => {
      const doc = followUp();
      doc.cases[5]!.tms_id = 'shopqa-21';
      expect(validateDocument(doc).errors).toContain("RET-12-TC-06: shopqa-21 is the same TMS case as RET-12-TC-01's — one TMS case, one entry");
      doc.cases[5]!.tms_id = 21;
      expect(validateDocument(doc).errors).toContain("RET-12-TC-06: 21 is the same TMS case as RET-12-TC-01's — one TMS case, one entry");
      doc.cases[5]!.tms_id = 'the old one';
      expect(validateDocument(doc).errors).toContain("RET-12-TC-06: tms_id 'the old one' is not a TMS case id such as SHOPQA-12");
    });
  });

  it('accepts the published design the publisher tests start from, with its approval intact', () => {
    const result = validateFile(join(REPO_ROOT, 'tests', 'fixtures', 'published-design.yaml'));
    expect(result.errors).toEqual([]);
    // A small hand-made file: short cases and no invalid inputs, which the validator only warns about.
    for (const warning of result.warnings) expect(warning).toMatch(/an e2e case is a journey|no invalid-value steps/);
  });

  it('flags duplicate ids, wrong prefixes and weak titles', () => {
    const doc = example();
    doc.cases[1]!.id = 'RET-12-TC-01';
    doc.cases[2]!.id = 'XYZ-1-TC-03';
    doc.cases[3]!.title = 'Verify sale item returns';
    const result = validateDocument(doc);
    expect(result.errors).toContain('cases: duplicate id RET-12-TC-01');
    expect(result.errors).toContain("XYZ-1-TC-03: case id must start with 'RET-12-TC-'");
    expect(result.warnings.some((w) => w.includes('title starts with "Verify"'))).toBe(true);
  });
});
