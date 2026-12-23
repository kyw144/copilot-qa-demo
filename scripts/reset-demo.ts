// npm run demo:reset [-- --all]
// Clears what agents changed during a demo run: comments and transitions in the mock Jira,
// test cases in the mock TMS. Generated files under test-design/ are kept unless you pass --all.

import { existsSync, readdirSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { REPO_ROOT, stateDir } from '../mcp-servers/shared/state.ts';

if (process.env.QA_FLOW_STAGE) {
  console.error(`npm run demo:reset can't run from inside a pipeline stage (${process.env.QA_FLOW_STAGE}): it deletes the mocks' state and, with --all, the designs.`);
  process.exit(1);
}

const dir = stateDir();
if (existsSync(dir)) {
  rmSync(dir, { recursive: true, force: true });
  console.log(`Removed mock Jira/TMS state: ${dir}`);
} else {
  console.log('No mock state to remove.');
}

if (process.argv.includes('--all')) {
  const designDir = join(REPO_ROOT, 'test-design');
  for (const entry of existsSync(designDir) ? readdirSync(designDir) : []) {
    if (/^[A-Z][A-Z0-9]+-\d+$/.test(entry)) {
      rmSync(join(designDir, entry), { recursive: true, force: true });
      console.log(`Removed test-design/${entry}`);
    }
  }
}

console.log('The mock servers pick up the clean state on their next call; no restart needed.');
