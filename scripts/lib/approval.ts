// The human approval of a test design, as more than two fields anyone can type.
//
// `npm run design:approve -- <KEY>` is run by a person. It stamps the file with who approved, when,
// and a hash of what they approved. The validator then refuses a `reviewed` or `published` file whose
// content no longer matches that hash. So a change after the review can't ride along on the approval,
// and typing `status: reviewed` into the file, as a model or a person in a hurry might, approves nothing.
//
// The hash covers the whole file except what changes later without changing what was reviewed:
// `status`, the stamp itself, the `tms_id` the publisher writes into a new case, and `tms_updated_at`,
// the publisher's note of when the TMS case last changed. Fields added to the format later are covered
// without a change here.
//
// What this is not: proof of who approved. The hash has no key, so anyone who can run code in the
// repository can compute it. A guard hook keeps Copilot from running the command, and a pull request
// review on test-design/ is the control to add where it matters.

import { createHash } from 'node:crypto';
import { isMap, isScalar, parseDocument } from 'yaml';
import type { TestCaseDocument } from './test-case-file.ts';

export interface Approval {
  /** When the file was approved, ISO 8601. */
  at: string;
  /** sha256 of the approved content, as `sha256:<hex>`. */
  hash: string;
}

/** A test design as the approval code sees it. The stamp is part of the format; the alias is kept for readers. */
export type ApprovableDocument = TestCaseDocument;

/** JSON with object keys in a fixed order, so formatting and key order in the YAML don't matter. */
function canonical(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(canonical).join(',')}]`;
  if (value instanceof Date) return JSON.stringify(value.toISOString());
  if (value && typeof value === 'object') {
    const entries = Object.entries(value as Record<string, unknown>)
      .filter(([, v]) => v !== undefined)
      .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0));
    return `{${entries.map(([k, v]) => `${JSON.stringify(k)}:${canonical(v)}`).join(',')}}`;
  }
  return JSON.stringify(value ?? null);
}

export function contentHash(doc: ApprovableDocument): string {
  const { status: _status, approval: _approval, ...content } = doc;
  const reviewed = {
    ...content,
    // A new case gets its tms_id from the publisher, after the approval. For update, retire and keep
    // the tms_id names the existing case the reviewer agreed to touch, so there it is covered.
    cases: (doc.cases ?? []).map((tc) => {
      const { tms_updated_at: _bookkeeping, ...reviewedCase } = tc;
      if ((tc.action ?? 'new') !== 'new') return reviewedCase;
      const { tms_id: _writtenByThePublisher, ...rest } = reviewedCase;
      return rest;
    }),
  };
  return `sha256:${createHash('sha256').update(canonical(reviewed), 'utf8').digest('hex')}`;
}

/**
 * Why a file that claims to be reviewed or published isn't validly approved; undefined when it is.
 * A draft needs no approval, and a stamp left on a draft from an earlier approval is ignored: the
 * next approval replaces it.
 */
export function approvalProblem(doc: ApprovableDocument): string | undefined {
  if (doc.status === 'draft') return undefined;
  const stamp = doc.approval;
  if (!stamp || typeof stamp.hash !== 'string' || typeof stamp.at !== 'string') {
    return (
      `status is '${doc.status}' but nobody approved this file — a person approves a design with ` +
      `\`npm run design:approve -- ${doc.ticket}\`, which sets status, reviewed_by and the approval stamp. Set status back to draft`
    );
  }
  if (stamp.hash !== contentHash(doc)) {
    return (
      `the file changed after ${doc.reviewed_by || 'the reviewer'} approved it on ${stamp.at.slice(0, 10)}. ` +
      `Set status back to draft to keep working on it; a person then approves the new content with \`npm run design:approve -- ${doc.ticket}\``
    );
  }
  return undefined;
}

/** The fields an approval sets. The approver's name is part of what the hash covers. */
export function approvalOf(doc: ApprovableDocument, by: string, now = new Date()): { status: 'reviewed'; reviewed_by: string; approval: Approval } {
  const name = by.trim();
  if (!name) throw new Error('An approval needs the name of the person who approves.');
  return {
    status: 'reviewed',
    reviewed_by: name,
    approval: { at: now.toISOString().replace(/\.\d{3}Z$/, 'Z'), hash: contentHash({ ...doc, reviewed_by: name }) },
  };
}

/**
 * The text of a test-cases.yaml with the approval written into it. Comments, order and layout of the
 * file stay as they are; only `status`, `reviewed_by` and `approval` change.
 */
export function stampApproval(yamlText: string, by: string, now = new Date()): string {
  const document = parseDocument(yamlText);
  if (document.errors.length > 0) throw new Error(`cannot parse YAML: ${document.errors[0]!.message}`);
  if (!isMap(document.contents)) throw new Error('The file is not a test design: it has no top-level fields.');
  const stamp = approvalOf(document.toJS() as ApprovableDocument, by, now);
  document.set('status', stamp.status);
  document.set('reviewed_by', stamp.reviewed_by);
  if (document.has('approval')) {
    document.set('approval', stamp.approval);
  } else {
    // Next to the name it belongs to, not at the end of the file after the cases.
    const items = document.contents.items;
    const at = items.findIndex((pair) => isScalar(pair.key) && pair.key.value === 'reviewed_by');
    items.splice(at + 1, 0, document.createPair('approval', stamp.approval));
  }
  // No re-wrapping of long lines and no padding inside [a, b]: the file keeps its layout.
  return document.toString({ lineWidth: 0, flowCollectionPadding: false });
}
