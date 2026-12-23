import { describe, expect, it } from 'vitest';
import { JqlError, matches, parseJql, sortIssues, type MatchableIssue, type MatchContext } from '../mcp-servers/jira-mock/src/jql.ts';

const ctx: MatchContext = {
  now: new Date('2026-12-01T12:00:00Z'),
  currentUser: 'Marta Hnatiuk (QA Engineer)',
  openSprints: ['Sprint 42'],
  futureSprints: ['Sprint 43'],
};

function issue(overrides: Partial<MatchableIssue>): MatchableIssue {
  return {
    key: 'SHOP-1',
    project: 'SHOP',
    projectName: 'Acme Shop Web',
    type: 'Story',
    status: 'To Do',
    priority: 'Medium',
    labels: [],
    components: [],
    fixVersions: [],
    created: '2026-11-01T00:00:00Z',
    updated: '2026-11-01T00:00:00Z',
    summary: 'A summary',
    description: '',
    comments: [],
    ...overrides,
  };
}

const run = (jql: string, i: MatchableIssue) => matches(i, parseJql(jql), ctx);

describe('parseJql', () => {
  it('parses AND/OR groups and ORDER BY', () => {
    const parsed = parseJql('project = SHOP AND status = "Ready for QA" OR labels in (security, account) ORDER BY priority DESC, key');
    expect(parsed.groups).toHaveLength(2);
    expect(parsed.groups[0]).toEqual([
      { field: 'project', op: '=', values: ['SHOP'] },
      { field: 'status', op: '=', values: ['Ready for QA'] },
    ]);
    expect(parsed.groups[1]).toEqual([{ field: 'labels', op: 'in', values: ['security', 'account'] }]);
    expect(parsed.orderBy).toEqual([
      { field: 'priority', direction: 'desc' },
      { field: 'key', direction: 'asc' },
    ]);
  });

  it('accepts an empty query', () => {
    expect(parseJql('   ').groups).toEqual([[]]);
  });

  it('rejects grouping parentheses with a helpful message', () => {
    expect(() => parseJql('(status = Done OR status = "To Do") AND project = SHOP')).toThrow(/parentheses/);
  });

  it('rejects unterminated strings', () => {
    expect(() => parseJql('summary ~ "discount')).toThrow(JqlError);
  });
});

describe('matching', () => {
  it('matches equality case-insensitively, including project name', () => {
    const i = issue({ status: 'Ready for QA' });
    expect(run('status = "ready for qa"', i)).toBe(true);
    expect(run('project = "Acme Shop Web"', i)).toBe(true);
    expect(run('status != "Ready for QA"', i)).toBe(false);
  });

  it('treats labels and components as lists', () => {
    const i = issue({ labels: ['checkout', 'web'], components: ['Web Checkout'] });
    expect(run('labels = web', i)).toBe(true);
    expect(run('labels in (security, checkout)', i)).toBe(true);
    expect(run('labels not in (checkout)', i)).toBe(false);
    expect(run('component = "Web Checkout"', i)).toBe(true);
    expect(run('labels is EMPTY', issue({}))).toBe(true);
  });

  it('supports text search across summary, description and comments', () => {
    const i = issue({ summary: 'Apply a discount code', comments: ['re-validate on every cart change'] });
    expect(run('text ~ "cart change"', i)).toBe(true);
    expect(run('summary ~ discount', i)).toBe(true);
    expect(run('summary !~ discount', i)).toBe(false);
  });

  it('resolves currentUser(), openSprints() and relative dates', () => {
    const i = issue({ assignee: 'Marta Hnatiuk (QA Engineer)', sprint: 'Sprint 42', updated: '2026-11-28T10:00:00Z' });
    expect(run('assignee = currentUser()', i)).toBe(true);
    expect(run('assignee = "Marta Hnatiuk"', i)).toBe(true);
    expect(run('sprint in openSprints()', i)).toBe(true);
    expect(run('updated >= -7d', i)).toBe(true);
    expect(run('updated >= -2d', i)).toBe(false);
    expect(run('created < 2026-11-02', i)).toBe(true);
  });

  it('compares priorities by rank', () => {
    expect(run('priority >= High', issue({ priority: 'Highest' }))).toBe(true);
    expect(run('priority > High', issue({ priority: 'Medium' }))).toBe(false);
  });

  it('explains unsupported fields', () => {
    expect(() => run('watcher = someone', issue({}))).toThrow(/not supported/);
  });
});

describe('sortIssues', () => {
  it('orders keys numerically and by priority rank', () => {
    const a = issue({ key: 'SHOP-9', priority: 'Low' });
    const b = issue({ key: 'SHOP-10', priority: 'Highest' });
    const c = issue({ key: 'SHOP-100', priority: 'Medium' });
    expect(sortIssues([c, b, a], []).map((i) => i.key)).toEqual(['SHOP-9', 'SHOP-10', 'SHOP-100']);
    expect(sortIssues([a, b, c], [{ field: 'priority', direction: 'desc' }]).map((i) => i.key)).toEqual([
      'SHOP-10',
      'SHOP-100',
      'SHOP-9',
    ]);
  });
});
