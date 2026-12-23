// Installs the personal ("global") instructions from global/personal-instructions.md into the
// user-level locations Copilot reads. Dry run by default.
//   ~/.copilot/copilot-instructions.md   Copilot CLI, VS Code (Copilot harness, the default for new sessions),
//                                        JetBrains' Copilot CLI agent — they share one runtime
//   JetBrains global-copilot-instructions.md   JetBrains' own chat agent
//
//   npm run global:install                  show what would be written
//   npm run global:install -- --apply       write the files (existing files are backed up first)
//   npm run global:install -- --uninstall   remove files this script installed
//
// Only files carrying the marker line below are ever overwritten without a backup or removed.

import { copyFileSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { homedir, platform } from 'node:os';
import { dirname, join } from 'node:path';
import { REPO_ROOT } from '../mcp-servers/shared/state.ts';

const MARKER = '<!-- installed by copilot-qa-demo: scripts/install-global.ts -->';
const SOURCE = join(REPO_ROOT, 'global', 'personal-instructions.md');

interface Target {
  surface: string;
  path: string;
}

function targets(): Target[] {
  const home = homedir();
  const copilotHome = process.env.COPILOT_HOME ?? join(home, '.copilot');
  const jetbrains =
    platform() === 'win32'
      ? join(process.env.LOCALAPPDATA ?? join(home, 'AppData', 'Local'), 'github-copilot', 'intellij')
      : join(home, '.config', 'github-copilot', 'intellij');
  return [
    { surface: 'Copilot CLI + VS Code + JetBrains CLI agent', path: join(copilotHome, 'copilot-instructions.md') },
    { surface: 'JetBrains chat agent', path: join(jetbrains, 'global-copilot-instructions.md') },
  ];
}

function render(): string {
  const body = readFileSync(SOURCE, 'utf8').trimEnd();
  return `${MARKER}\n\n${body}\n`;
}

const args = new Set(process.argv.slice(2));
const apply = args.has('--apply');
const uninstall = args.has('--uninstall');

for (const t of targets()) {
  const exists = existsSync(t.path);
  const ours = exists && readFileSync(t.path, 'utf8').includes(MARKER);

  if (uninstall) {
    if (ours) {
      rmSync(t.path);
      console.log(`removed   ${t.surface}: ${t.path}`);
    } else {
      console.log(`skipped   ${t.surface}: ${exists ? 'file was not installed by this script' : 'nothing installed'}`);
    }
    continue;
  }

  const action = !exists ? 'create' : ours ? 'update' : 'backup+replace';
  if (!apply) {
    console.log(`would ${action.padEnd(15)} ${t.surface}: ${t.path}`);
    continue;
  }
  mkdirSync(dirname(t.path), { recursive: true });
  if (exists && !ours) {
    const backup = `${t.path}.bak-${new Date().toISOString().replaceAll(':', '-')}`;
    copyFileSync(t.path, backup);
    console.log(`backed up ${t.path} -> ${backup}`);
  }
  writeFileSync(t.path, render(), 'utf8');
  console.log(`${action.padEnd(15)} ${t.surface}: ${t.path}`);
}

if (!apply && !uninstall) console.log('\nDry run. Re-run with --apply to write these files.');
