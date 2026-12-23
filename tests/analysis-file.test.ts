// What scripts read out of an analysis.md: verdict, open questions, assumptions, and which cases
// rest on an assumption without saying so.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { parse } from 'yaml';
import { assumptions, openQuestions, unmarkedAssumptions, verdictOf } from '../scripts/lib/analysis-file.ts';
import { REPO_ROOT, type TestCaseDocument } from '../scripts/lib/test-case-file.ts';

const ANALYSIS = `# RET-12 — Return an item: test analysis

| | |
|---|---|
| Ticket | RET-12 (Story, Ready for QA, priority High) |
| Verdict | **Ready with questions** |

## Risks

1. Not a question.

## Open questions

1. Which carrier label is printed? The cases assume DHL. *(affects RET-12-TC-01)*
2. Is the day of delivery day 0 or day 1?
   The cases assume day 0. *(blocks TC-02 and RET-12-TC-04)*
3. What are the shipping costs of a return? *(affects all amount steps)*
4. Does SHOP-9-TC-03 still apply? *(another ticket's case)*

## Assumptions

- The label is a DHL label. *(see open question 1)*
- The delivery day is day 0. *(see open questions 2 and 3)*
- Returns are free of charge. *(see open question 3)*

## Coverage

| Criterion | Test cases |
|---|---|
| AC-1 | RET-12-TC-01 |
`;

/** The skill's example, without the assumption it carries: each test adds its own. */
function example(): TestCaseDocument {
  const doc = parse(readFileSync(join(REPO_ROOT, '.github', 'skills', 'cover-story', 'assets', 'example-test-cases.yaml'), 'utf8')) as TestCaseDocument;
  for (const tc of doc.cases) delete tc.assumptions;
  return doc;
}

describe('reading an analysis', () => {
  it('finds the verdict, whatever the emphasis', () => {
    expect(verdictOf(ANALYSIS)).toBe('ready-with-questions');
    expect(verdictOf('| Verdict | Ready |')).toBe('ready');
    expect(verdictOf('| Verdict | `Not ready` — two rules are missing |')).toBe('not-ready');
    expect(verdictOf('| Verdict | Ready / Ready with questions / Not ready |'), 'the unfilled template').toBe('ready');
    expect(verdictOf('# no table')).toBeUndefined();
  });

  it('reads open questions and assumptions as numbered items, wrapped lines included', () => {
    expect(openQuestions(ANALYSIS).map((q) => q.number)).toEqual([1, 2, 3, 4]);
    expect(openQuestions(ANALYSIS)[1]!.text).toBe('2. Is the day of delivery day 0 or day 1? The cases assume day 0. *(blocks TC-02 and RET-12-TC-04)*');
    expect(assumptions(ANALYSIS).map((a) => a.text)).toEqual([
      '- The label is a DHL label. *(see open question 1)*',
      '- The delivery day is day 0. *(see open questions 2 and 3)*',
      '- Returns are free of charge. *(see open question 3)*',
    ]);
    expect(openQuestions('# nothing here')).toEqual([]);
    expect(assumptions('## Assumptions\n\n- None.\n')).toEqual([]);
    expect(assumptions('## Assumptions\n\nNone.\n')).toEqual([]);
  });
});

describe('assumptions the cases do not name', () => {
  it('says so once when no case names any', () => {
    expect(unmarkedAssumptions(ANALYSIS, example())).toEqual([expect.stringContaining('the analysis lists 3 assumption(s), and no case says which of them it rests on')]);
    expect(unmarkedAssumptions('## Assumptions\n\n- None.\n', example())).toEqual([]);
    expect(unmarkedAssumptions('# no such section', example())).toEqual([]);
  });

  it('names the cases an open question points at, once some cases are marked', () => {
    const doc = example();
    doc.cases[0]!.assumptions = ['The label is a DHL label (open question 1)'];
    // Question 2 names TC-02 and TC-04; question 3 names no case, question 4 another ticket's case.
    expect(unmarkedAssumptions(ANALYSIS, doc)).toEqual([
      'RET-12-TC-02: the analysis has an assumption behind this case (open question 2, 3), but the case lists no `assumptions`',
      'RET-12-TC-04: the analysis has an assumption behind this case (open question 2, 3), but the case lists no `assumptions`',
    ]);
    doc.cases[1]!.assumptions = ['Delivery day is day 0 (open question 2)'];
    doc.cases[3]!.assumptions = ['Delivery day is day 0 (open question 2)'];
    expect(unmarkedAssumptions(ANALYSIS, doc)).toEqual([]);
  });

  it('leaves retired cases alone', () => {
    const doc = example();
    doc.cases[0]!.assumptions = ['The label is a DHL label (open question 1)'];
    doc.cases[1] = { id: 'RET-12-TC-02', title: doc.cases[1]!.title, action: 'retire', tms_id: 'SHOPQA-3', reason: 'The rule is gone with RET-12.' };
    expect(unmarkedAssumptions(ANALYSIS, doc).map((warning) => warning.slice(0, 12))).toEqual(['RET-12-TC-04']);
  });
});
