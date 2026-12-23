import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { JiraStore, NotFoundError } from '../mcp-servers/jira-mock/src/store.ts';
import { REPO_ROOT } from '../mcp-servers/shared/state.ts';

let dir: string;
let store: JiraStore;

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'jira-mock-'));
  store = new JiraStore({
    dataDir: join(REPO_ROOT, 'mock-data', 'jira'),
    stateFile: join(dir, 'jira-state.json'),
    now: () => new Date('2026-12-01T12:00:00Z'),
  });
});

afterEach(() => rmSync(dir, { recursive: true, force: true }));

describe('JiraStore', () => {
  it('returns a Jira-shaped issue with description, comments, links and parent', () => {
    const issue = store.getIssue('SCRUM-12');
    expect(issue.key).toBe('SCRUM-12');
    const f = issue.fields as Record<string, any>;
    expect(f.summary).toBe('Apply a discount code at checkout');
    expect(f.status.name).toBe('Ready for QA');
    expect(f.description).toContain('## Acceptance criteria');
    // As in Atlassian's v2 tools, comment bodies are served by listComments, not by getIssue.
    expect(f.comment).toEqual({ total: 3, note: expect.stringContaining('listJiraIssueComments') });
    expect(store.listComments('SCRUM-12').comments[1]!.body).toContain('re-validated on every cart change');
    expect(store.listComments('SCRUM-12', { orderBy: '-created', maxResults: 1 }).comments[0]!.author.displayName).toBe('Taras Melnyk (Developer)');
    expect(f.issuelinks[0].outwardIssue.key).toBe('SCRUM-14');
    expect(f.issuelinks[0].outwardIssue.fields.summary).toContain('Cart total');
    expect(f.parent.key).toBe('SCRUM-11');
    expect(f.customfield_10016).toBe(5);
    expect(issue.names).toMatchObject({ customfield_10016: 'Story Points' });
  });

  it('accepts lower-case keys and numeric ids, and limits fields when asked', () => {
    expect(store.getIssue('scrum-13').key).toBe('SCRUM-13');
    expect(store.getIssue('10013').key).toBe('SCRUM-13');
    const slim = store.getIssue('SCRUM-13', ['summary', 'status']);
    expect(Object.keys(slim.fields)).toEqual(['summary', 'status']);
  });

  it('reports a missing issue the way Jira does', () => {
    expect(() => store.getIssue('SHOP-999')).toThrow(NotFoundError);
  });

  it('searches with JQL and paginates', () => {
    const ready = store.search('project = SCRUM AND status = "Ready for QA" ORDER BY key');
    expect(ready.issues.map((i) => i.key)).toEqual(['SCRUM-12', 'SCRUM-13', 'SCRUM-14', 'SCRUM-16', 'SCRUM-17']);
    const children = store.search('parent = SCRUM-11');
    expect(children.issues.map((i) => i.key)).toEqual(['SCRUM-12', 'SCRUM-16', 'SCRUM-17']);
    const page = store.search('project = SCRUM', { maxResults: 2, startAt: 2 });
    expect(page.total).toBe(14);
    expect(page.issues.map((i) => i.key)).toEqual(['SCRUM-6', 'SCRUM-7']);
    expect(page.isLast).toBe(false);
  });

  it('persists comments and transitions in the state file', () => {
    const comment = store.addOrEditComment('SCRUM-12', 'Test cases published: SHOPQA-1 … SHOPQA-12');
    expect(comment.author.displayName).toBe('Marta Hnatiuk (QA Engineer)');

    const fresh = new JiraStore({
      dataDir: join(REPO_ROOT, 'mock-data', 'jira'),
      stateFile: join(dir, 'jira-state.json'),
    });
    const f = fresh.getIssue('SCRUM-12').fields as Record<string, any>;
    expect(f.comment.total).toBe(4);
    expect(fresh.listComments('SCRUM-12').comments[3]!.body).toContain('SHOPQA-1');
    expect(f.updated).toBe('2026-12-01T12:00:00.000Z');

    // Your own comment can be edited; other people's cannot.
    fresh.addOrEditComment('SCRUM-12', 'Test cases published: SHOPQA-7 … SHOPQA-18', comment.id);
    expect(fresh.listComments('SCRUM-12').comments[3]!.body).toContain('SHOPQA-18');
    expect(() => fresh.addOrEditComment('SCRUM-12', 'hijack', '12001')).toThrow(/belongs to another user/);

    expect(store.getTransitions('SCRUM-12').transitions.map((t) => t.to.name)).not.toContain('Ready for QA');
    expect(store.transitionIssue('SCRUM-12', 'Start testing')).toEqual({ key: 'SCRUM-12', from: 'Ready for QA', to: 'In Testing' });
    expect(store.search('status = "In Testing"').issues.map((i) => i.key)).toEqual(['SCRUM-5', 'SCRUM-12']);
  });

  it('lists the configured project', () => {
    expect(store.listProjects()).toMatchObject([{ key: 'SCRUM', name: 'Acme Shop Web' }]);
  });
});
