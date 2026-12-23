// design:init creates the per-ticket folder that Copilot's file tool can't create by itself.
import { mkdirSync, mkdtempSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { initDesign } from '../scripts/lib/init-design.ts';

let root: string;
beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), 'init-design-'));
});
afterEach(() => rmSync(root, { recursive: true, force: true }));

describe('design:init', () => {
  it('creates test-design/<KEY>/, also when test-design/ does not exist yet', () => {
    expect(initDesign('SCRUM-12', root)).toMatchObject({ key: 'SCRUM-12', created: true });
    expect(statSync(join(root, 'test-design', 'SCRUM-12')).isDirectory()).toBe(true);
  });

  it('is safe to run twice and normalises the key', () => {
    initDesign('SCRUM-12', root);
    expect(initDesign(' scrum-12 ', root)).toMatchObject({ key: 'SCRUM-12', created: false });
  });

  it('rejects anything that is not a Jira key, including paths', () => {
    for (const bad of ['', 'SCRUM', 'SHOP-', '101', '../SHOP-1', 'SHOP-1/x', 'SHOP-1\\x']) {
      expect(() => initDesign(bad, root)).toThrow(/not a Jira key/);
    }
  });

  it('refuses when a file is in the way', () => {
    mkdirSync(join(root, 'test-design'));
    writeFileSync(join(root, 'test-design', 'SCRUM-12'), 'not a folder');
    expect(() => initDesign('SCRUM-12', root)).toThrow(/is a file/);
  });
});
