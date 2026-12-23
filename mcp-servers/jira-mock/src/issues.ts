// Loads mock Jira issues from Markdown files with YAML front matter (mock-data/jira/*.md).
// To demo with your own ticket, copy one of the files, change the key and the text.

import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { parse as parseYaml } from 'yaml';

export interface SourceComment {
  author: string;
  created: string;
  body: string;
}

export interface SourceLink {
  type: string;
  key: string;
  summary?: string;
  status?: string;
}

export interface SourceAttachment {
  name: string;
  mimeType?: string;
  description?: string;
}

export interface SourceIssue {
  key: string;
  type: string;
  summary: string;
  status: string;
  priority?: string;
  severity?: string;
  labels?: string[];
  components?: string[];
  reporter?: string;
  assignee?: string;
  parent?: string;
  sprint?: string;
  storyPoints?: number;
  environment?: string;
  fixVersions?: string[];
  affectsVersions?: string[];
  created: string;
  updated: string;
  links?: SourceLink[];
  attachments?: SourceAttachment[];
  comments?: SourceComment[];
  /** Markdown body of the file. */
  description: string;
}

export interface SourceProject {
  key: string;
  name: string;
  lead?: string;
  description?: string;
}

const FRONT_MATTER = /^---\r?\n([\s\S]*?)\r?\n---\r?\n?([\s\S]*)$/;
const REQUIRED = ['key', 'type', 'summary', 'status', 'created', 'updated'] as const;

export function parseIssueMarkdown(text: string, fileName: string): SourceIssue {
  const match = FRONT_MATTER.exec(text);
  if (!match) throw new Error(`${fileName}: missing YAML front matter (--- ... ---)`);
  const meta = (parseYaml(match[1] ?? '') ?? {}) as Record<string, unknown>;
  for (const field of REQUIRED) {
    if (meta[field] === undefined || meta[field] === null || meta[field] === '') {
      throw new Error(`${fileName}: front matter is missing '${field}'`);
    }
  }
  return { ...(meta as Omit<SourceIssue, 'description'>), key: String(meta.key).toUpperCase(), description: (match[2] ?? '').trim() };
}

/** Every *.md file except README.md and files starting with '_' is an issue. */
export function loadIssues(dir: string): SourceIssue[] {
  return readdirSync(dir)
    .filter((f) => f.endsWith('.md') && !f.startsWith('_') && f.toLowerCase() !== 'readme.md')
    .map((f) => parseIssueMarkdown(readFileSync(join(dir, f), 'utf8'), f))
    .sort((a, b) => compareKeys(a.key, b.key));
}

export function loadProjects(dir: string): SourceProject[] {
  try {
    return (parseYaml(readFileSync(join(dir, '_projects.yaml'), 'utf8')) ?? []) as SourceProject[];
  } catch {
    return [];
  }
}

export function issueNumber(key: string): number {
  return Number(key.split('-')[1] ?? 0);
}

export function projectKey(key: string): string {
  return key.split('-')[0] ?? key;
}

export function compareKeys(a: string, b: string): number {
  const pa = projectKey(a);
  const pb = projectKey(b);
  return pa === pb ? issueNumber(a) - issueNumber(b) : pa.localeCompare(pb);
}
