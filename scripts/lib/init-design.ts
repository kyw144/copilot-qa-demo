// Creates test-design/<KEY>/, the folder the agents write analysis.md and test-cases.yaml into.
// Copilot's file tool doesn't create missing folders, and an agent may not be allowed to run mkdir,
// so the skills run `npm run design:init -- <KEY>` before writing.
import { existsSync, mkdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { REPO_ROOT } from './test-case-file.ts';

export const TICKET_KEY = /^[A-Z][A-Z0-9]+-[0-9]+$/;

export interface InitResult {
  key: string;
  dir: string;
  created: boolean;
}

export function initDesign(rawKey: string, root: string = REPO_ROOT): InitResult {
  const key = rawKey.trim().toUpperCase();
  if (!TICKET_KEY.test(key)) {
    throw new Error(`"${rawKey}" is not a Jira key such as SCRUM-12.`);
  }
  const dir = join(root, 'test-design', key);
  if (existsSync(dir)) {
    if (!statSync(dir).isDirectory()) {
      throw new Error(`test-design/${key} exists but is a file, not a folder. Remove it, then run this again.`);
    }
    return { key, dir, created: false };
  }
  mkdirSync(dir, { recursive: true });
  return { key, dir, created: true };
}
