// Human-friendly views of test-design/<KEY>/test-cases.yaml: a short Markdown table for reviewing in
// the chat, and a CSV export for people who prefer a spreadsheet. Both are generated from the YAML,
// which stays the one file that is edited and published. The model only pastes the table, so a
// small model can't drop or reword a case on the way.

import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { parse as parseYaml } from 'yaml';
import { REPO_ROOT, actionOf, isWritten, type TestCase, type TestCaseDocument } from './test-case-file.ts';
import { TICKET_KEY } from './init-design.ts';

/** test-design/<KEY>/test-cases.yaml. Only a Jira key is accepted, never a path. */
export function designFile(rawKey: string, root = REPO_ROOT): string {
  const key = rawKey.trim().toUpperCase();
  if (!TICKET_KEY.test(key)) throw new Error(`"${rawKey}" is not a Jira key such as SCRUM-12.`);
  return join(root, 'test-design', key, 'test-cases.yaml');
}

export function loadDesign(key: string, root = REPO_ROOT): TestCaseDocument {
  const file = designFile(key, root);
  if (!existsSync(file)) {
    throw new Error(`No test cases yet: ${file.slice(root.length + 1).replaceAll('\\', '/')} doesn't exist.`);
  }
  return parseYaml(readFileSync(file, 'utf8')) as TestCaseDocument;
}

const cell = (text: string) => text.replace(/\s*\r?\n\s*/g, ' ').replaceAll('|', '\\|').trim();

function intent(tc: TestCase): string {
  const action = actionOf(tc);
  if ((action === 'update' || action === 'retire') && tc.reason?.trim()) return tc.reason;
  if (action === 'keep') return `Still covers ${(tc.covers ?? []).join(', ')} as it is`;
  if (tc.objective?.trim()) return tc.objective;
  const first = tc.steps?.[0];
  return first ? `${first.action} → ${first.expected}` : '';
}

function actionCounts(doc: TestCaseDocument): string {
  const n = (action: string) => doc.cases.filter((tc) => actionOf(tc) === action).length;
  return [`${n('new')} new`, `${n('update')} updated`, `${n('retire')} retired`, `${n('keep')} kept`]
    .filter((part) => !part.startsWith('0 '))
    .join(', ');
}

/** The review table: one row per case, plus a line with the counts the reviewer cares about. */
export function reviewTable(doc: TestCaseDocument): string {
  // An Action column only when the design touches existing TMS cases (a follow-up story).
  const followUp = doc.cases.some((tc) => actionOf(tc) !== 'new');
  const written = doc.cases.filter(isWritten);
  const byPriority = ['critical', 'high', 'medium', 'low']
    .map((p) => [p, written.filter((tc) => tc.priority === p).length] as const)
    .filter(([, n]) => n > 0)
    .map(([p, n]) => `${n} ${p}`)
    .join(', ');
  const what = followUp ? actionCounts(doc) : `${doc.cases.length} cases`;
  const header = ['Case', ...(followUp ? ['Action'] : []), 'Title', 'Priority', 'Covers', 'Steps', 'Intent'];
  const rows = doc.cases.map((tc) => {
    const action = actionOf(tc);
    return [
      tc.id,
      ...(followUp ? [action === 'new' ? 'new' : `${action} ${tc.tms_id ?? '?'}`] : []),
      cell(tc.title),
      tc.priority ?? '—',
      (tc.covers ?? []).join(', ') || '—',
      tc.steps ? String(tc.steps.length) : '—',
      cell(intent(tc)),
    ];
  });
  return [
    `**${doc.ticket}: ${what} for ${doc.acceptance_criteria.length} acceptance criteria** (${byPriority || 'nothing to write'}), status \`${doc.status}\``,
    '',
    `| ${header.join(' | ')} |`,
    `|${header.map(() => '---').join('|')}|`,
    ...rows.map((r) => `| ${r.join(' | ')} |`),
    ...assumptionList(doc),
  ].join('\n');
}

/** What the cases take for granted that the ticket doesn't say: the reviewer should see it next to the cases. */
function assumptionList(doc: TestCaseDocument): string[] {
  const lines = doc.cases
    .filter((tc) => actionOf(tc) !== 'retire')
    .flatMap((tc) => (tc.assumptions ?? []).map((assumption) => `- ${tc.id}: ${cell(assumption)}`));
  if (lines.length === 0) return [];
  return ['', '**Assumptions**, not in the ticket. Each goes into the TMS with its case, marked as an assumption:', ...lines];
}

const CSV_COLUMNS = [
  'ID', 'Action', 'Reason', 'Title', 'Priority', 'Type', 'Behavior', 'Layer', 'Covers', 'Objective',
  'Preconditions', 'Steps', 'Test data', 'Assumptions', 'Tags', 'Automation', 'TMS id',
] as const;

/** Text from a ticket must stay text: a cell starting with = + - @ would run as a spreadsheet formula. */
const formulaSafe = (v: string) => (/^[=+\-@\t\r]/.test(v) ? `'${v}` : v);

function csvRow(values: string[], separator: string): string {
  return values
    .map(formulaSafe)
    .map((v) => (/["\r\n]/.test(v) || v.includes(separator) ? `"${v.replaceAll('"', '""')}"` : v))
    .join(separator);
}

/**
 * CSV for Excel and Google Sheets: a UTF-8 byte order mark so Excel reads € and ї correctly, quoted
 * cells for line breaks, CRLF between rows. Excel splits on the list separator of the user's region,
 * which is ';' in much of Europe, so the separator can be changed.
 */
export function toCsv(doc: TestCaseDocument, separator: ',' | ';' = ','): string {
  const lines = [csvRow([...CSV_COLUMNS], separator)];
  for (const tc of doc.cases) {
    const steps = (tc.steps ?? [])
      .map((s, i) => `${i + 1}. ${s.action}${s.data ? ` [${s.data}]` : ''} → ${s.expected}`)
      .join('\n');
    const testData = Object.entries(tc.test_data ?? {}).map(([k, v]) => `${k}: ${v}`).join('\n');
    lines.push(csvRow([
      tc.id, actionOf(tc), tc.reason ?? '', tc.title, tc.priority ?? '', tc.type ?? '', tc.behavior ?? '', tc.layer ?? '',
      (tc.covers ?? []).join(', '), tc.objective ?? '', (tc.preconditions ?? []).join('\n'), steps, testData,
      (tc.assumptions ?? []).join('\n'), (tc.tags ?? []).join(', '), tc.automation ?? '', tc.tms_id == null ? '' : String(tc.tms_id),
    ], separator));
  }
  return `${BOM}${lines.join('\r\n')}\r\n`;
}

/** Written as a char code so the invisible character never ends up in the source. */
export const BOM = String.fromCharCode(0xfeff);
