import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { parse } from 'yaml';
import { REPO_ROOT, type TestCaseDocument } from '../scripts/lib/test-case-file.ts';
import { BOM, designFile, reviewTable, toCsv } from '../scripts/lib/design-review.ts';

const EXAMPLE = join(REPO_ROOT, '.github', 'skills', 'cover-story', 'assets', 'example-test-cases.yaml');
const example = (): TestCaseDocument => parse(readFileSync(EXAMPLE, 'utf8'));

describe('review table', () => {
  it('has one row per case and a headline with the counts', () => {
    const table = reviewTable(example()).split('\n');
    expect(table[0]).toBe('**RET-12: 4 cases for 4 acceptance criteria** (4 high), status `draft`');
    expect(table.filter((l) => l.startsWith('| RET-12-TC-'))).toHaveLength(4);
    expect(table).toContain(
      '| RET-12-TC-03 | Opened items after day 30 and sale items at any time are refused | high | AC-3 | 4 | Each refusal reason shows its own message and creates no return. |',
    );
  });

  it('lists what the cases assume below the table, so the reviewer sees it with the cases', () => {
    const doc = example();
    expect(reviewTable(doc).split('\n').slice(-3)).toEqual([
      '',
      '**Assumptions**, not in the ticket. Each goes into the TMS with its case, marked as an assumption:',
      "- RET-12-TC-04: Days are counted in the shop's time zone, Europe/Kyiv; the ticket names none (open question 1)",
    ]);
    doc.cases[1]!.assumptions = ['Store credit never expires (open question 2)', 'A return label costs nothing | open question 3'];
    expect(reviewTable(doc).split('\n').slice(-3, -1)).toEqual([
      '- RET-12-TC-02: Store credit never expires (open question 2)',
      '- RET-12-TC-02: A return label costs nothing \\| open question 3',
    ]);
    for (const tc of doc.cases) delete tc.assumptions;
    expect(reviewTable(doc)).not.toContain('Assumptions');
  });

  it('keeps the table intact when a title has a pipe or a case has no objective', () => {
    const doc = example();
    doc.cases[0]!.title = 'Refund | store credit choice';
    delete doc.cases[1]!.objective;
    const table = reviewTable(doc);
    expect(table).toContain('| Refund \\| store credit choice |');
    expect(table).toContain('confirm that it is unopened → The return summary offers "Store credit €80.00"');
  });
});

describe('CSV export', () => {
  it('starts with a byte order mark and quotes cells with line breaks', () => {
    const csv = toCsv(example());
    expect(csv.startsWith(`${BOM}ID,Action,Reason,Title,Priority,`)).toBe(true);
    const rows = csv.slice(1).split('\r\n');
    expect(rows).toHaveLength(6); // header, 4 cases, trailing newline
    expect(rows[1]).toContain('"1. Sign in, open ""My orders"" and select the order delivered 10 days ago → The order shows status ""Delivered"", its delivery date, and a ""Return an item"" button next to the jacket\n2. Start a return for the jacket with the reason ""Doesn\'t fit"" [days since delivery = 10] → The return summary offers ""Full refund €80.00"" to the original payment method\n3. Confirm the return');
  });

  it('keeps text that looks like a formula as text', () => {
    const doc = example();
    doc.cases[0]!.title = '=HYPERLINK("http://example.test","click")';
    expect(toCsv(doc).split('\r\n')[1]).toContain(`"'=HYPERLINK(""http://example.test"",""click"")"`);
  });

  it('accepts only a Jira key, never a path', () => {
    expect(() => designFile('../../outside')).toThrow(/not a Jira key/);
    expect(designFile(' scrum-12 ').replaceAll('\\', '/')).toMatch(/test-design\/SCRUM-12\/test-cases\.yaml$/);
  });

  it('can use a semicolon for Excel in regions where that is the list separator', () => {
    const header = toCsv(example(), ';').slice(1).split('\r\n')[0];
    expect(header).toBe('ID;Action;Reason;Title;Priority;Type;Behavior;Layer;Covers;Objective;Preconditions;Steps;Test data;Assumptions;Tags;Automation;TMS id');
  });
});
