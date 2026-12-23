// The scorer that turns a design into a number. Its expectation files are data, so a typo in a
// scope or a regular expression would silently never match: these tests read every file strictly.
import { mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';
import { parse } from 'yaml';
import { REPO_ROOT } from '../scripts/lib/test-case-file.ts';
import { report, scoreDesign } from './score-run.ts';

const SCOPES = ['step', 'case', 'criterion', 'question', 'analysis', 'design'];
const dir = join(REPO_ROOT, 'tests', 'expectations');

describe('expectation files', () => {
  for (const file of readdirSync(dir).filter((f) => f.endsWith('.yaml'))) {
    it(`${file}: every expectation is well-formed`, () => {
      const data = parse(readFileSync(join(dir, file), 'utf8'));
      expect(`${data.ticket}.yaml`).toBe(file);
      const all = [...data.expectations, ...(data.extras ?? [])];
      expect(new Set(all.map((e: { id: string }) => e.id)).size).toBe(all.length);
      for (const e of all) {
        expect(typeof e.expect, e.id).toBe('string');
        expect(e.check !== undefined || (e.needs ?? []).length > 0, `${e.id} checks something`).toBe(true);
        if (e.check !== undefined) expect(e.check, e.id).toBe('budget');
        for (const need of e.needs ?? []) {
          const keys = Object.keys(need).filter((k) => k !== 'match_case');
          expect(keys.length, `${e.id}: one scope per need`).toBe(1);
          expect(SCOPES, `${e.id}: ${keys[0]}`).toContain(keys[0]);
          for (const pattern of need[keys[0]!]) expect(() => new RegExp(pattern, 'iu'), `${e.id}: /${pattern}/`).not.toThrow();
        }
      }
    });
  }
});

describe('scoring a design', () => {
  const folder = mkdtempSync(join(tmpdir(), 'score-test-'));
  afterAll(() => rmSync(folder, { recursive: true, force: true }));

  it('scores a design for another ticket low, and says what is missing', () => {
    // The skill's example is a returns story, so against SCRUM-12's expectations only the budget holds.
    const example = readFileSync(join(REPO_ROOT, '.github', 'skills', 'cover-story', 'assets', 'example-test-cases.yaml'), 'utf8');
    writeFileSync(join(folder, 'test-cases.yaml'), example, 'utf8');
    writeFileSync(join(folder, 'analysis.md'), '## Open questions\n\n1. Nothing about discount codes.\n', 'utf8');
    const score = scoreDesign(folder, 'SCRUM-12');
    expect(score.validation.errors).toEqual([]);
    expect(score.total).toBe(12);
    expect(score.expectations.filter((e) => e.passed).map((e) => e.id)).toEqual(['case-budget']);
    expect(report(score)).toContain('SCRUM-12: 1 of 12 expectations met. 4 cases for 4 criteria');
    expect(() => scoreDesign(folder, 'NOPE-1')).toThrow('No expectations for NOPE-1');
  });
});
