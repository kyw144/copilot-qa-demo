// What scripts read out of test-design/<KEY>/analysis.md: the verdict, the open questions and the
// assumptions. The analysis is prose for people, written from a template, so everything here reads
// leniently and returns nothing when a part isn't there. It is used to connect the analysis to the
// cases: an assumption the analysis makes must show up in the case that rests on it, so it reaches
// the test management system labelled as an assumption instead of as a fact.

import { isActive, type TestCaseDocument } from './test-case-file.ts';

export type Verdict = 'ready' | 'ready-with-questions' | 'not-ready';

export interface AnalysisItem {
  /** Position in its list, from 1: the number people refer to ("open question 2"). */
  number: number;
  text: string;
}

/** The lines of a "## <title>" section, up to the next heading of the same or a higher level. */
function section(analysis: string, title: RegExp): string[] | undefined {
  const lines = analysis.split(/\r?\n/);
  const start = lines.findIndex((line) => /^##\s/.test(line) && title.test(line.replace(/^##\s+/, '')));
  if (start < 0) return undefined;
  const rest = lines.slice(start + 1);
  const end = rest.findIndex((line) => /^##?\s/.test(line));
  return end < 0 ? rest : rest.slice(0, end);
}

/** The items of a numbered or bulleted list, wrapped lines joined. */
function listItems(lines: string[] | undefined): AnalysisItem[] {
  const items: string[] = [];
  for (const line of lines ?? []) {
    if (/^\s*(\d+[.)]|[-*])\s+/.test(line)) items.push(line.trim());
    else if (items.length > 0 && line.trim()) items[items.length - 1] += ` ${line.trim()}`;
  }
  return items.map((text, i) => ({ number: Number(/^(\d+)[.)]/.exec(text)?.[1] ?? i + 1), text }));
}

/** The verdict row of the table at the top of the analysis. */
export function verdictOf(analysis: string): Verdict | undefined {
  const cell = /^\|\s*Verdict\s*\|\s*([^|]+)\|/im.exec(analysis)?.[1]?.replace(/[*_`]/g, '').trim().toLowerCase();
  if (!cell) return undefined;
  if (cell.startsWith('not ready')) return 'not-ready';
  if (cell.startsWith('ready with')) return 'ready-with-questions';
  if (cell.startsWith('ready')) return 'ready';
  return undefined;
}

/** The items under "## Open questions". */
export function openQuestions(analysis: string): AnalysisItem[] {
  return listItems(section(analysis, /^open questions/i));
}

const NOTHING = /^([-*]|\d+[.)])\s*[*_]*(none|n\/a|no assumptions|nothing)\b/i;

/** The items under "## Assumptions". A list that only says "None" is no assumption. */
export function assumptions(analysis: string): AnalysisItem[] {
  return listItems(section(analysis, /^assumptions/i)).filter((item) => !NOTHING.test(item.text));
}

/** The ids of this ticket's cases that a piece of text names: SCRUM-12-TC-03, or just TC-03. */
function caseIdsIn(text: string, ticket: string): string[] {
  return [...text.matchAll(/\b(?:([A-Z][A-Z0-9]+-\d+)-)?TC-(\d{2,3})\b/g)]
    .filter((match) => !match[1] || match[1] === ticket)
    .map((match) => `${ticket}-TC-${match[2]}`);
}

/** The numbers of the open questions a piece of text points at: "see open question 2", "questions 2 and 5". */
function questionNumbersIn(text: string): number[] {
  const numbers: number[] = [];
  for (const match of text.matchAll(/\bquestions?\s+((?:\d+(?:\s*(?:,|and|&)\s*)?)+)/gi)) {
    numbers.push(...[...match[1]!.matchAll(/\d+/g)].map((n) => Number(n[0])));
  }
  return numbers;
}

/**
 * Cases that rest on an assumption of the analysis without saying so. Two things have to line up in
 * the analysis for a case to be named: an assumption that points at an open question, and that
 * question naming the case. Anything vaguer ("affects all amount steps") is left to the reviewer.
 */
export function unmarkedAssumptions(analysis: string, doc: TestCaseDocument): string[] {
  const assumed = assumptions(analysis);
  if (assumed.length === 0) return [];
  const cases = doc.cases.filter(isActive);
  if (!cases.some((tc) => (tc.assumptions ?? []).length > 0)) {
    return [
      `the analysis lists ${assumed.length} assumption(s), and no case says which of them it rests on. Add \`assumptions\` to each case ` +
        'whose expected results depend on one, so the case reaches the TMS with the assumption named',
    ];
  }
  const questions = new Map(openQuestions(analysis).map((question) => [question.number, question]));
  const warnings: string[] = [];
  for (const tc of cases) {
    if ((tc.assumptions ?? []).length > 0) continue;
    const behind = assumed.filter((assumption) =>
      questionNumbersIn(assumption.text).some((number) => caseIdsIn(questions.get(number)?.text ?? '', doc.ticket).includes(tc.id)),
    );
    if (behind.length === 0) continue;
    const numbers = [...new Set(behind.flatMap((assumption) => questionNumbersIn(assumption.text)))].join(', ');
    warnings.push(`${tc.id}: the analysis has an assumption behind this case (open question ${numbers}), but the case lists no \`assumptions\``);
  }
  return warnings;
}
