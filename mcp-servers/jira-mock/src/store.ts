// The mock Jira's data layer: issues come from mock-data/jira/*.md, and whatever agents
// change during a demo (comments, status transitions) is kept in .demo-state/jira-state.json.
// Issue files are re-read on every call, so tickets can be added or edited mid-demo.

import { loadIssues, loadProjects, issueNumber, projectKey, type SourceIssue, type SourceLink } from './issues.ts';
import { matches, parseJql, sortIssues, type MatchableIssue, type MatchContext } from './jql.ts';
import { readJsonFile, writeJsonFileAtomic } from '../../shared/state.ts';

export interface StoredComment {
  id: string;
  author: string;
  body: string;
  created: string;
}

interface JiraState {
  comments: Record<string, StoredComment[]>;
  status: Record<string, string>;
  updated: Record<string, string>;
}

export interface Transition {
  id: string;
  name: string;
  to: string;
  category: 'To Do' | 'In Progress' | 'Done';
}

/** One simple workflow for every issue: any status can move to any other. */
export const WORKFLOW: Transition[] = [
  { id: '11', name: 'To Do', to: 'To Do', category: 'To Do' },
  { id: '21', name: 'Start progress', to: 'In Progress', category: 'In Progress' },
  { id: '31', name: 'Ready for QA', to: 'Ready for QA', category: 'In Progress' },
  { id: '41', name: 'Start testing', to: 'In Testing', category: 'In Progress' },
  { id: '51', name: 'Done', to: 'Done', category: 'Done' },
];

export const DEFAULT_SEARCH_FIELDS = ['summary', 'issuetype', 'status', 'priority', 'assignee', 'labels', 'parent', 'updated'];

const CUSTOM_FIELD_NAMES: Record<string, string> = {
  customfield_10016: 'Story Points',
  customfield_10020: 'Sprint',
  customfield_10050: 'Severity',
};

export interface JiraStoreOptions {
  dataDir: string;
  stateFile: string;
  baseUrl?: string;
  cloudId?: string;
  /** The person the agent acts for; comments are written as this user, like a real OAuth session. */
  currentUser?: string;
  currentUserEmail?: string;
  openSprints?: string[];
  futureSprints?: string[];
  now?: () => Date;
}

export class NotFoundError extends Error {}

export class JiraStore {
  readonly baseUrl: string;
  readonly cloudId: string;
  readonly currentUser: string;
  readonly currentUserEmail: string;
  private readonly now: () => Date;
  private readonly openSprints: string[];
  private readonly futureSprints: string[];
  private readonly opts: JiraStoreOptions;

  constructor(opts: JiraStoreOptions) {
    this.opts = opts;
    this.baseUrl = opts.baseUrl ?? 'https://jira.acme-shop.test';
    this.cloudId = opts.cloudId ?? '00000000-mock-4000-a000-acmeshop0001';
    this.currentUser = opts.currentUser ?? 'Marta Hnatiuk (QA Engineer)';
    this.currentUserEmail = opts.currentUserEmail ?? 'marta.hnatiuk@acme-shop.test';
    this.now = opts.now ?? (() => new Date());
    this.openSprints = opts.openSprints ?? ['Sprint 42'];
    this.futureSprints = opts.futureSprints ?? ['Sprint 43'];
  }

  // -- reading ------------------------------------------------------------------------------

  listProjects() {
    const configured = loadProjects(this.opts.dataDir);
    const keys = new Set(this.sources().map((s) => projectKey(s.key)));
    for (const p of configured) keys.add(p.key);
    return [...keys].sort().map((key, i) => {
      const p = configured.find((c) => c.key === key);
      return {
        id: String(10000 + i),
        key,
        name: p?.name ?? key,
        description: p?.description ?? '',
        lead: p?.lead ? { displayName: p.lead } : null,
        issueTypes: ['Epic', 'Story', 'Bug', 'Task'].map((name) => ({ name })),
        self: `${this.baseUrl}/rest/api/3/project/${key}`,
      };
    });
  }

  getIssue(issueIdOrKey: string, fields?: string[]) {
    const all = this.sources();
    const src = this.find(all, issueIdOrKey);
    return this.toJson(src, all, this.state(), fields);
  }

  /** Comments are served separately, as in Atlassian's v2 MCP tools (getJiraIssue has no comment bodies). */
  listComments(issueIdOrKey: string, options: { maxResults?: number; startAt?: number; orderBy?: 'created' | '-created' } = {}) {
    const all = this.sources();
    const src = this.find(all, issueIdOrKey);
    const comments = this.comments(src, this.state());
    if (options.orderBy === '-created') comments.reverse();
    const startAt = Math.max(0, options.startAt ?? 0);
    const maxResults = Math.min(Math.max(1, options.maxResults ?? 50), 100);
    const page = comments.slice(startAt, startAt + maxResults);
    return {
      issueKey: src.key,
      startAt,
      maxResults,
      total: comments.length,
      isLast: startAt + page.length >= comments.length,
      comments: page.map((c) => ({
        id: c.id,
        author: { displayName: c.author },
        body: c.body,
        created: c.created,
        updated: c.created,
      })),
    };
  }

  search(jql: string, options: { maxResults?: number; startAt?: number; fields?: string[] } = {}) {
    const all = this.sources();
    const state = this.state();
    const parsed = parseJql(jql);
    const ctx: MatchContext = {
      now: this.now(),
      currentUser: this.currentUser,
      openSprints: this.openSprints,
      futureSprints: this.futureSprints,
    };
    const matching = sortIssues(
      all.map((s) => this.toMatchable(s, state)).filter((m) => matches(m, parsed, ctx)),
      parsed.orderBy,
    );
    const startAt = Math.max(0, options.startAt ?? 0);
    const maxResults = Math.min(Math.max(1, options.maxResults ?? 50), 100);
    const page = matching.slice(startAt, startAt + maxResults);
    const fields = options.fields && options.fields.length > 0 ? options.fields : DEFAULT_SEARCH_FIELDS;
    return {
      startAt,
      maxResults,
      total: matching.length,
      isLast: startAt + page.length >= matching.length,
      issues: page.map((m) => this.toJson(this.find(all, m.key), all, state, fields)),
    };
  }

  getTransitions(issueIdOrKey: string) {
    const all = this.sources();
    const src = this.find(all, issueIdOrKey);
    const current = this.state().status[src.key] ?? src.status;
    return {
      transitions: WORKFLOW.filter((t) => t.to !== current).map((t) => ({
        id: t.id,
        name: t.name,
        to: { name: t.to, statusCategory: { name: t.category } },
      })),
    };
  }

  // -- writing ------------------------------------------------------------------------------

  /** Adds a comment, or edits one when commentId is given (only comments written through the MCP server). */
  addOrEditComment(issueIdOrKey: string, body: string, commentId?: string) {
    const all = this.sources();
    const src = this.find(all, issueIdOrKey);
    if (!body.trim()) throw new Error('Comment body must not be empty.');
    const state = this.state();
    const existing = state.comments[src.key] ?? [];
    const timestamp = this.now().toISOString();
    let comment: StoredComment;
    if (commentId) {
      const own = existing.find((c) => c.id === commentId);
      if (!own) {
        const isSeed = this.comments(src, { comments: {}, status: {}, updated: {} }).some((c) => c.id === commentId);
        throw new Error(isSeed ? `Comment ${commentId} belongs to another user and cannot be edited.` : `Comment ${commentId} not found on ${src.key}.`);
      }
      own.body = body.trim();
      comment = own;
    } else {
      comment = {
        id: String(issueNumber(src.key) * 1000 + 500 + existing.length + 1),
        author: this.currentUser,
        body: body.trim(),
        created: timestamp,
      };
      state.comments[src.key] = [...existing, comment];
    }
    state.updated[src.key] = timestamp;
    this.save(state);
    return {
      id: comment.id,
      self: `${this.baseUrl}/rest/api/3/issue/${this.issueId(src.key)}/comment/${comment.id}`,
      author: { displayName: comment.author },
      body: comment.body,
      created: comment.created,
      updated: timestamp,
    };
  }

  transitionIssue(issueIdOrKey: string, transitionIdOrName: string) {
    const all = this.sources();
    const src = this.find(all, issueIdOrKey);
    const wanted = transitionIdOrName.trim().toLowerCase();
    const transition = WORKFLOW.find(
      (t) => t.id === wanted || t.name.toLowerCase() === wanted || t.to.toLowerCase() === wanted,
    );
    if (!transition) {
      throw new Error(`Unknown transition '${transitionIdOrName}'. Available: ${WORKFLOW.map((t) => `${t.id} (${t.name})`).join(', ')}`);
    }
    const state = this.state();
    const from = state.status[src.key] ?? src.status;
    state.status[src.key] = transition.to;
    state.updated[src.key] = this.now().toISOString();
    this.save(state);
    return { key: src.key, from, to: transition.to };
  }

  // -- helpers ------------------------------------------------------------------------------

  private sources(): SourceIssue[] {
    return loadIssues(this.opts.dataDir);
  }

  private state(): JiraState {
    return readJsonFile<JiraState>(this.opts.stateFile, () => ({ comments: {}, status: {}, updated: {} }));
  }

  private save(state: JiraState): void {
    writeJsonFileAtomic(this.opts.stateFile, state);
  }

  private issueId(key: string): string {
    return String(10000 + issueNumber(key));
  }

  private find(all: SourceIssue[], issueIdOrKey: string): SourceIssue {
    const wanted = issueIdOrKey.trim().toUpperCase();
    const src = all.find((s) => s.key === wanted || this.issueId(s.key) === wanted);
    if (!src) throw new NotFoundError(`Issue ${issueIdOrKey} does not exist or you do not have permission to see it.`);
    return src;
  }

  private comments(src: SourceIssue, state: JiraState): StoredComment[] {
    const fromFile = (src.comments ?? []).map((c, i) => ({
      id: String(issueNumber(src.key) * 1000 + i + 1),
      author: c.author,
      body: c.body.trim(),
      created: c.created,
    }));
    return [...fromFile, ...(state.comments[src.key] ?? [])];
  }

  private toMatchable(src: SourceIssue, state: JiraState): MatchableIssue {
    const project = projectKey(src.key);
    return {
      key: src.key,
      project,
      projectName: loadProjects(this.opts.dataDir).find((p) => p.key === project)?.name,
      type: src.type,
      status: state.status[src.key] ?? src.status,
      priority: src.priority,
      labels: src.labels ?? [],
      components: src.components ?? [],
      assignee: src.assignee,
      reporter: src.reporter,
      parent: src.parent,
      sprint: src.sprint,
      fixVersions: src.fixVersions ?? [],
      created: src.created,
      updated: state.updated[src.key] ?? src.updated,
      summary: src.summary,
      description: src.description,
      comments: this.comments(src, state).map((c) => c.body),
    };
  }

  private statusCategory(status: string): string {
    return WORKFLOW.find((t) => t.to.toLowerCase() === status.toLowerCase())?.category ?? 'In Progress';
  }

  private linkJson(link: SourceLink, all: SourceIssue[], index: number, ownKey: string) {
    const target = all.find((s) => s.key === link.key.toUpperCase());
    const linked = {
      id: target ? this.issueId(target.key) : undefined,
      key: link.key.toUpperCase(),
      fields: {
        summary: target?.summary ?? link.summary ?? '',
        status: { name: target?.status ?? link.status ?? 'Unknown' },
        issuetype: target ? { name: target.type } : undefined,
        priority: target?.priority ? { name: target.priority } : undefined,
      },
    };
    const phrase = link.type.trim().toLowerCase();
    const types: Record<string, { name: string; inward: string; outward: string; direction: 'inward' | 'outward' }> = {
      'relates to': { name: 'Relates', inward: 'relates to', outward: 'relates to', direction: 'outward' },
      blocks: { name: 'Blocks', inward: 'is blocked by', outward: 'blocks', direction: 'outward' },
      'is blocked by': { name: 'Blocks', inward: 'is blocked by', outward: 'blocks', direction: 'inward' },
      duplicates: { name: 'Duplicate', inward: 'is duplicated by', outward: 'duplicates', direction: 'outward' },
      'is duplicated by': { name: 'Duplicate', inward: 'is duplicated by', outward: 'duplicates', direction: 'inward' },
      clones: { name: 'Cloners', inward: 'is cloned by', outward: 'clones', direction: 'outward' },
      'is cloned by': { name: 'Cloners', inward: 'is cloned by', outward: 'clones', direction: 'inward' },
    };
    const t = types[phrase] ?? { name: link.type, inward: link.type, outward: link.type, direction: 'outward' as const };
    return {
      id: String(issueNumber(ownKey) * 100 + index + 1),
      type: { name: t.name, inward: t.inward, outward: t.outward },
      [t.direction === 'outward' ? 'outwardIssue' : 'inwardIssue']: linked,
    };
  }

  private toJson(src: SourceIssue, all: SourceIssue[], state: JiraState, fields?: string[]) {
    const status = state.status[src.key] ?? src.status;
    const parent = src.parent ? all.find((s) => s.key === src.parent) : undefined;
    const comments = this.comments(src, state);
    const project = this.listProjects().find((p) => p.key === projectKey(src.key));

    const allFields: Record<string, unknown> = {
      summary: src.summary,
      issuetype: { name: src.type, subtask: false },
      project: { key: projectKey(src.key), name: project?.name ?? projectKey(src.key) },
      status: { name: status, statusCategory: { name: this.statusCategory(status) } },
      priority: src.priority ? { name: src.priority } : null,
      labels: src.labels ?? [],
      components: (src.components ?? []).map((name) => ({ name })),
      reporter: src.reporter ? { displayName: src.reporter } : null,
      assignee: src.assignee ? { displayName: src.assignee } : null,
      parent: src.parent
        ? {
            key: src.parent,
            fields: {
              summary: parent?.summary ?? '',
              issuetype: { name: parent?.type ?? 'Epic' },
              status: { name: parent ? (state.status[parent.key] ?? parent.status) : 'Unknown' },
            },
          }
        : null,
      fixVersions: (src.fixVersions ?? []).map((name) => ({ name })),
      versions: (src.affectsVersions ?? []).map((name) => ({ name })),
      environment: src.environment ?? null,
      created: src.created,
      updated: state.updated[src.key] ?? src.updated,
      description: src.description,
      issuelinks: (src.links ?? []).map((l, i) => this.linkJson(l, all, i, src.key)),
      attachment: (src.attachments ?? []).map((a, i) => ({
        id: String(issueNumber(src.key) * 100 + 50 + i),
        filename: a.name,
        mimeType: a.mimeType ?? 'application/octet-stream',
        description: a.description ?? '',
      })),
      // Like Atlassian's v2 tools, comment bodies are not part of the issue: use listJiraIssueComments.
      comment: { total: comments.length, note: 'Comment bodies are not included; call listJiraIssueComments.' },
      customfield_10016: src.storyPoints ?? null,
      customfield_10020: src.sprint
        ? [{ name: src.sprint, state: this.openSprints.includes(src.sprint) ? 'active' : this.futureSprints.includes(src.sprint) ? 'future' : 'closed' }]
        : null,
      customfield_10050: src.severity ? { value: src.severity } : null,
    };

    const wantAll = !fields || fields.length === 0 || fields.includes('*all') || fields.includes('*navigable');
    const selected = wantAll
      ? allFields
      : Object.fromEntries(Object.entries(allFields).filter(([name]) => fields.includes(name)));

    const names = Object.fromEntries(
      Object.keys(selected)
        .filter((f) => f in CUSTOM_FIELD_NAMES)
        .map((f) => [f, CUSTOM_FIELD_NAMES[f]]),
    );

    return {
      id: this.issueId(src.key),
      key: src.key,
      self: `${this.baseUrl}/rest/api/3/issue/${this.issueId(src.key)}`,
      fields: selected,
      ...(Object.keys(names).length > 0 ? { names } : {}),
    };
  }
}
