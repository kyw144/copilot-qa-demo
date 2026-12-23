// A small JQL subset for the mock Jira — enough for the queries an agent typically writes:
//   project = SCRUM AND status = "Ready for QA" ORDER BY priority DESC
//   key in (SCRUM-12, SCRUM-14)          labels = security OR text ~ "discount"
//   parent = SCRUM-11                     sprint in openSprints()
//   assignee = currentUser()              updated >= -7d
// Clauses are combined with AND/OR (AND binds tighter); grouping parentheses are not supported.

export type Operator = '=' | '!=' | '~' | '!~' | '>' | '>=' | '<' | '<=' | 'in' | 'not in' | 'is' | 'is not';

export interface Clause {
  field: string;
  op: Operator;
  values: string[];
}

export interface OrderBy {
  field: string;
  direction: 'asc' | 'desc';
}

/** groups are OR-ed together; the clauses inside one group are AND-ed. */
export interface ParsedJql {
  groups: Clause[][];
  orderBy: OrderBy[];
}

export class JqlError extends Error {}

/** The shape the matcher needs; the store builds it from the issue file plus demo state. */
export interface MatchableIssue {
  key: string;
  project: string;
  projectName?: string;
  type: string;
  status: string;
  priority?: string;
  labels: string[];
  components: string[];
  assignee?: string;
  reporter?: string;
  parent?: string;
  sprint?: string;
  fixVersions: string[];
  created: string;
  updated: string;
  summary: string;
  description: string;
  comments: string[];
}

export interface MatchContext {
  now: Date;
  currentUser: string;
  openSprints: string[];
  futureSprints: string[];
}

type TokenKind = 'word' | 'string' | 'op' | 'lparen' | 'rparen' | 'comma';
interface Token {
  kind: TokenKind;
  value: string;
}

function tokenize(jql: string): Token[] {
  const tokens: Token[] = [];
  let i = 0;
  while (i < jql.length) {
    const ch = jql[i] as string;
    if (/\s/.test(ch)) {
      i++;
      continue;
    }
    if (ch === '"' || ch === "'") {
      let j = i + 1;
      let value = '';
      while (j < jql.length && jql[j] !== ch) {
        if (jql[j] === '\\' && j + 1 < jql.length) {
          value += jql[j + 1];
          j += 2;
          continue;
        }
        value += jql[j];
        j++;
      }
      if (j >= jql.length) throw new JqlError(`Unterminated string starting at position ${i}`);
      tokens.push({ kind: 'string', value });
      i = j + 1;
      continue;
    }
    if (ch === '(') {
      tokens.push({ kind: 'lparen', value: ch });
      i++;
      continue;
    }
    if (ch === ')') {
      tokens.push({ kind: 'rparen', value: ch });
      i++;
      continue;
    }
    if (ch === ',') {
      tokens.push({ kind: 'comma', value: ch });
      i++;
      continue;
    }
    const two = jql.slice(i, i + 2);
    if (two === '!=' || two === '!~' || two === '>=' || two === '<=') {
      tokens.push({ kind: 'op', value: two });
      i += 2;
      continue;
    }
    if (ch === '=' || ch === '~' || ch === '>' || ch === '<') {
      tokens.push({ kind: 'op', value: ch });
      i++;
      continue;
    }
    let j = i;
    while (j < jql.length && !/[\s(),=!~<>"']/.test(jql[j] as string)) j++;
    let word = jql.slice(i, j);
    // Function calls such as currentUser() or openSprints() become a single word.
    if (jql.slice(j, j + 2) === '()') {
      word += '()';
      j += 2;
    }
    if (word.length === 0) throw new JqlError(`Unexpected character '${ch}' at position ${i}`);
    tokens.push({ kind: 'word', value: word });
    i = j;
  }
  return tokens;
}

export function parseJql(jql: string): ParsedJql {
  const tokens = tokenize(jql);
  let pos = 0;
  const peek = (): Token | undefined => tokens[pos];
  const next = (): Token | undefined => tokens[pos++];
  const isKeyword = (t: Token | undefined, kw: string): boolean => t?.kind === 'word' && t.value.toLowerCase() === kw;
  const isValue = (t: Token | undefined): t is Token => t !== undefined && (t.kind === 'word' || t.kind === 'string');

  const parseClause = (): Clause => {
    const f = next();
    if (!f) throw new JqlError('Unexpected end of query');
    if (f.kind === 'lparen') {
      throw new JqlError('Grouping parentheses are not supported by the mock Jira — use AND / OR without parentheses');
    }
    if (!isValue(f)) throw new JqlError(`Expected a field name but found '${(f as Token).value}'`);
    const field = f.value.toLowerCase();

    const opToken = next();
    let op: Operator;
    if (opToken?.kind === 'op') op = opToken.value as Operator;
    else if (isKeyword(opToken, 'in')) op = 'in';
    else if (isKeyword(opToken, 'not')) {
      if (!isKeyword(next(), 'in')) throw new JqlError('Expected IN after NOT');
      op = 'not in';
    } else if (isKeyword(opToken, 'is')) {
      if (isKeyword(peek(), 'not')) {
        next();
        op = 'is not';
      } else op = 'is';
    } else {
      const found = opToken ? ` but found '${(opToken as Token).value}'` : '';
      throw new JqlError(`Expected an operator after '${f.value}'${found}`);
    }

    if (op === 'in' || op === 'not in') {
      const t = next();
      if (t?.kind === 'word' && t.value.endsWith('()')) return { field, op, values: [t.value] };
      if (t?.kind !== 'lparen') throw new JqlError(`Expected '(' after ${op.toUpperCase()}`);
      const values: string[] = [];
      for (;;) {
        const v = next();
        if (!isValue(v)) throw new JqlError('Expected a value inside the list');
        values.push(v.value);
        const sep = next();
        if (sep?.kind === 'rparen') break;
        if (sep?.kind !== 'comma') throw new JqlError("Expected ',' or ')' inside the list");
      }
      return { field, op, values };
    }

    const v = next();
    if (!isValue(v)) throw new JqlError(`Expected a value after '${f.value} ${op}'`);
    if ((op === 'is' || op === 'is not') && !['empty', 'null'].includes(v.value.toLowerCase())) {
      throw new JqlError('IS / IS NOT only support EMPTY or NULL');
    }
    return { field, op, values: [v.value] };
  };

  const groups: Clause[][] = [[]];
  const orderBy: OrderBy[] = [];

  while (pos < tokens.length) {
    if (isKeyword(peek(), 'order')) {
      next();
      if (!isKeyword(next(), 'by')) throw new JqlError('Expected BY after ORDER');
      for (;;) {
        const f = next();
        if (!isValue(f)) throw new JqlError('Expected a field after ORDER BY');
        let direction: 'asc' | 'desc' = 'asc';
        if (isKeyword(peek(), 'asc') || isKeyword(peek(), 'desc')) direction = (next() as Token).value.toLowerCase() as 'asc' | 'desc';
        orderBy.push({ field: f.value.toLowerCase(), direction });
        if (peek()?.kind !== 'comma') break;
        next();
      }
      if (pos < tokens.length) throw new JqlError(`Unexpected '${(peek() as Token).value}' after ORDER BY`);
      break;
    }
    (groups[groups.length - 1] as Clause[]).push(parseClause());
    const t = peek();
    if (!t) break;
    if (isKeyword(t, 'and')) {
      next();
      continue;
    }
    if (isKeyword(t, 'or')) {
      next();
      groups.push([]);
      continue;
    }
    if (isKeyword(t, 'order')) continue;
    throw new JqlError(`Expected AND, OR or ORDER BY but found '${t.value}'`);
  }

  if (groups.some((g) => g.length === 0) && groups.length > 1) throw new JqlError('Dangling OR in query');
  return { groups, orderBy };
}

// ---------------------------------------------------------------------------------------------
// Matching

const FIELD_ALIASES: Record<string, string> = {
  issuekey: 'key',
  id: 'key',
  issuetype: 'type',
  type: 'type',
  component: 'components',
  components: 'components',
  label: 'labels',
  labels: 'labels',
  fixversion: 'fixversions',
  fixversions: 'fixversions',
  'epic link': 'parent',
  parent: 'parent',
  comment: 'comment',
  text: 'text',
};

const SUPPORTED_FIELDS = [
  'project', 'key', 'issuetype', 'status', 'priority', 'labels', 'component', 'assignee', 'reporter',
  'parent', 'sprint', 'fixVersion', 'summary', 'description', 'comment', 'text', 'created', 'updated',
];

const PRIORITY_RANK: Record<string, number> = { highest: 5, high: 4, medium: 3, low: 2, lowest: 1 };

function canonicalField(field: string): string {
  return FIELD_ALIASES[field] ?? field;
}

const norm = (s: string | undefined): string => (s ?? '').trim().toLowerCase();

function resolveFunction(value: string, ctx: MatchContext): string[] {
  const fn = value.toLowerCase();
  if (fn === 'currentuser()') return [ctx.currentUser];
  if (fn === 'opensprints()') return ctx.openSprints;
  if (fn === 'futuresprints()') return ctx.futureSprints;
  if (fn === 'closedsprints()') return [];
  if (fn === 'now()') return [ctx.now.toISOString()];
  if (fn === 'startofday()') {
    const d = new Date(ctx.now);
    d.setUTCHours(0, 0, 0, 0);
    return [d.toISOString()];
  }
  throw new JqlError(`Function ${value} is not supported by the mock Jira (supported: currentUser(), openSprints(), futureSprints(), closedSprints(), now(), startOfDay())`);
}

function expandValues(values: string[], ctx: MatchContext): string[] {
  return values.flatMap((v) => (v.endsWith('()') ? resolveFunction(v, ctx) : [v]));
}

function parseDateValue(value: string, ctx: MatchContext): number {
  const relative = /^([-+]?)(\d+)([mhdw])$/i.exec(value.trim());
  if (relative) {
    const sign = relative[1] === '+' ? 1 : -1;
    const n = Number(relative[2]);
    const unitMs = { m: 60_000, h: 3_600_000, d: 86_400_000, w: 604_800_000 }[(relative[3] as string).toLowerCase() as 'm' | 'h' | 'd' | 'w'];
    return ctx.now.getTime() + sign * n * unitMs;
  }
  const t = Date.parse(value.replaceAll('/', '-').replace(' ', 'T'));
  if (Number.isNaN(t)) throw new JqlError(`Cannot read '${value}' as a date (use 2026-11-20, "2026-11-20 14:00" or -7d)`);
  return t;
}

function personMatches(actual: string | undefined, expected: string): boolean {
  if (!actual) return false;
  const a = norm(actual);
  const e = norm(expected);
  return a === e || a.startsWith(e) || a.includes(e);
}

function textOf(issue: MatchableIssue, field: string): string {
  switch (field) {
    case 'summary':
      return issue.summary;
    case 'description':
      return issue.description;
    case 'comment':
      return issue.comments.join('\n');
    default:
      return [issue.summary, issue.description, ...issue.comments].join('\n');
  }
}

function matchesClause(issue: MatchableIssue, clause: Clause, ctx: MatchContext): boolean {
  const field = canonicalField(clause.field);
  const values = expandValues(clause.values, ctx);
  const { op } = clause;

  // Text search fields
  if (['summary', 'description', 'comment', 'text'].includes(field)) {
    const haystack = norm(textOf(issue, field));
    const needle = norm(values[0]).replaceAll('*', '');
    if (op === '~') return haystack.includes(needle);
    if (op === '!~') return !haystack.includes(needle);
    if (op === '=' && field === 'summary') return haystack === needle;
    if (op === 'is' || op === 'is not') return (op === 'is') === (haystack.length === 0);
    throw new JqlError(`Operator '${op}' is not supported for '${clause.field}' (use ~ or !~)`);
  }

  // Date fields
  if (field === 'created' || field === 'updated') {
    const actual = Date.parse(issue[field]);
    const expected = parseDateValue(values[0] ?? '', ctx);
    switch (op) {
      case '>': return actual > expected;
      case '>=': return actual >= expected;
      case '<': return actual < expected;
      case '<=': return actual <= expected;
      case '=': return new Date(actual).toISOString().slice(0, 10) === new Date(expected).toISOString().slice(0, 10);
      case '!=': return new Date(actual).toISOString().slice(0, 10) !== new Date(expected).toISOString().slice(0, 10);
      default: throw new JqlError(`Operator '${op}' is not supported for '${clause.field}'`);
    }
  }

  // Multi-valued fields
  if (field === 'labels' || field === 'components' || field === 'fixversions') {
    const list = (field === 'labels' ? issue.labels : field === 'components' ? issue.components : issue.fixVersions).map(norm);
    const wanted = values.map(norm);
    switch (op) {
      case '=': return list.includes(wanted[0] as string);
      case '!=': return !list.includes(wanted[0] as string);
      case 'in': return wanted.some((w) => list.includes(w));
      case 'not in': return !wanted.some((w) => list.includes(w));
      case 'is': return list.length === 0;
      case 'is not': return list.length > 0;
      default: throw new JqlError(`Operator '${op}' is not supported for '${clause.field}'`);
    }
  }

  // Single-valued fields
  let actual: string | undefined;
  let compare: (a: string | undefined, e: string) => boolean = (a, e) => norm(a) === norm(e);
  switch (field) {
    case 'project':
      actual = issue.project;
      compare = (a, e) => norm(a) === norm(e) || norm(issue.projectName) === norm(e);
      break;
    case 'key':
      actual = issue.key;
      break;
    case 'type':
      actual = issue.type;
      break;
    case 'status':
      actual = issue.status;
      break;
    case 'priority':
      actual = issue.priority;
      if (['>', '>=', '<', '<='].includes(op)) {
        const a = PRIORITY_RANK[norm(actual)] ?? 0;
        const e = PRIORITY_RANK[norm(values[0])];
        if (e === undefined) throw new JqlError(`Unknown priority '${values[0]}'`);
        return op === '>' ? a > e : op === '>=' ? a >= e : op === '<' ? a < e : a <= e;
      }
      break;
    case 'assignee':
      actual = issue.assignee;
      compare = personMatches;
      break;
    case 'reporter':
      actual = issue.reporter;
      compare = personMatches;
      break;
    case 'parent':
      actual = issue.parent;
      break;
    case 'sprint':
      actual = issue.sprint;
      break;
    default:
      throw new JqlError(`Field '${clause.field}' is not supported by the mock Jira. Supported fields: ${SUPPORTED_FIELDS.join(', ')}`);
  }

  switch (op) {
    case '=': return compare(actual, values[0] ?? '');
    case '!=': return actual !== undefined && !compare(actual, values[0] ?? '');
    case 'in': return values.some((v) => compare(actual, v));
    case 'not in': return actual !== undefined && !values.some((v) => compare(actual, v));
    case 'is': return actual === undefined || actual === '';
    case 'is not': return actual !== undefined && actual !== '';
    default: throw new JqlError(`Operator '${op}' is not supported for '${clause.field}'`);
  }
}

export function matches(issue: MatchableIssue, parsed: ParsedJql, ctx: MatchContext): boolean {
  return parsed.groups.some((group) => group.every((clause) => matchesClause(issue, clause, ctx)));
}

export function sortIssues(issues: MatchableIssue[], orderBy: OrderBy[]): MatchableIssue[] {
  const order = orderBy.length > 0 ? orderBy : [{ field: 'key', direction: 'asc' as const }];
  const keyOf = (issue: MatchableIssue, field: string): string | number => {
    switch (canonicalField(field)) {
      case 'key': return issue.project.padEnd(10) + String(Number(issue.key.split('-')[1])).padStart(8, '0');
      case 'created': return Date.parse(issue.created);
      case 'updated': return Date.parse(issue.updated);
      case 'priority': return PRIORITY_RANK[norm(issue.priority)] ?? 0;
      case 'status': return norm(issue.status);
      case 'summary': return norm(issue.summary);
      case 'type': return norm(issue.type);
      default: throw new JqlError(`Cannot ORDER BY '${field}' in the mock Jira (use key, created, updated, priority, status, summary or issuetype)`);
    }
  };
  return [...issues].sort((a, b) => {
    for (const { field, direction } of order) {
      const ka = keyOf(a, field);
      const kb = keyOf(b, field);
      if (ka < kb) return direction === 'asc' ? -1 : 1;
      if (ka > kb) return direction === 'asc' ? 1 : -1;
    }
    return 0;
  });
}
