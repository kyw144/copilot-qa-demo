// The field mapping from a case in test-cases.yaml to a case in the TMS (Qase's fields). This is the
// one place it is defined: the publisher (scripts/lib/publish.ts) uses it, and the publishing skill only describes what a reader of the TMS needs to know about it.

import { actionOf, type TestCase, type TestCaseDocument } from './test-case-file.ts';

export const TMS_PRIORITY: Record<string, { priority: string; severity: string }> = {
  critical: { priority: 'high', severity: 'critical' },
  high: { priority: 'high', severity: 'major' },
  medium: { priority: 'medium', severity: 'normal' },
  low: { priority: 'low', severity: 'minor' },
};

export const TMS_AUTOMATION: Record<string, string> = {
  candidate: 'to be automated',
  'not-suitable': 'manual',
  automated: 'automated',
};

export interface TmsCaseFields {
  title: string;
  description: string;
  preconditions: string;
  steps: Array<{ action: string; expected_result: string; data?: string }>;
  priority: string;
  severity: string;
  type: string;
  behavior: string;
  layer: string;
  automation: string;
  status: string;
  tags: string[];
  suite_id?: number;
}

export const sourceLine = (doc: TestCaseDocument, tc: TestCase) =>
  `Source: ${tc.id}, test-design/${doc.ticket}/test-cases.yaml (Jira ${doc.ticket})`;

/**
 * The tag of a case whose expected results rest on something the ticket doesn't say. The publisher
 * adds it with the assumptions and takes it away with them; every other tag only ever gets added.
 */
export const ASSUMPTIONS_TAG = 'has-assumptions';

const assumedPrefix = (ticket: string) => `Assumed, not in ${ticket}: `;

/** One line per assumption, so a tester who sees a step fail knows the expected value was a guess. */
export const assumptionLines = (doc: TestCaseDocument, tc: TestCase) => (tc.assumptions ?? []).map((text) => `${assumedPrefix(doc.ticket)}${text.trim()}`);
export const isAssumptionLine = (line: string, ticket: string) => line.startsWith(assumedPrefix(ticket));

/** The line an update or retirement appends to the existing case's description. */
export const changeLine = (doc: TestCaseDocument, tc: TestCase) =>
  `${actionOf(tc) === 'retire' ? 'Retired' : 'Updated'} for ${doc.ticket}: ${tc.reason ?? ''} (${tc.id})`;

/** A complete case (action new or update) in the TMS's terms. */
export function toTmsCase(doc: TestCaseDocument, tc: TestCase, suiteId?: number): TmsCaseFields {
  if (!tc.priority || !tc.type || !tc.behavior || !tc.steps) {
    throw new Error(`${tc.id}: only complete cases can be mapped (action ${actionOf(tc)})`);
  }
  const isA11y = tc.type === 'accessibility';
  const testData = Object.entries(tc.test_data ?? {}).map(([k, v]) => `- ${k}: ${v}`);
  const assumed = assumptionLines(doc, tc);
  return {
    title: tc.title,
    description: [...(tc.objective ? [`Objective: ${tc.objective}`, ''] : []), sourceLine(doc, tc), ...assumed].join('\n'),
    preconditions: [
      ...(tc.preconditions ?? []).map((p) => `- ${p}`),
      ...(testData.length > 0 ? ['', 'Test data:', ...testData] : []),
    ].join('\n'),
    steps: tc.steps.map((s) => ({ action: s.action, expected_result: s.expected, ...(s.data ? { data: s.data } : {}) })),
    ...TMS_PRIORITY[tc.priority]!,
    type: isA11y ? 'usability' : tc.type,
    behavior: tc.behavior === 'mixed' ? 'not set' : tc.behavior,
    layer: tc.layer ?? 'not set',
    automation: TMS_AUTOMATION[tc.automation ?? 'candidate']!,
    status: 'actual',
    tags: [...new Set([...(tc.tags ?? []), doc.ticket, ...(isA11y ? ['accessibility'] : []), ...(assumed.length > 0 ? [ASSUMPTIONS_TAG] : [])])],
    ...(suiteId === undefined ? {} : { suite_id: suiteId }),
  };
}
