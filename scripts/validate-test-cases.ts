// Usage:
//   npm run validate                         all test-design/**/test-cases.yaml
//   npm run validate -- test-design/SCRUM-12/test-cases.yaml
//   node scripts/validate-test-cases.ts --json <files...>   machine-readable output
// Exit code 1 when any file has errors. Warnings never fail the run.

import { resolve } from 'node:path';
import { findTestCaseFiles, validateFile, type ValidationResult } from './lib/test-case-file.ts';

const args = process.argv.slice(2);
const json = args.includes('--json');
const paths = args.filter((a) => !a.startsWith('--')).map((p) => resolve(p));
const files = paths.length > 0 ? paths : findTestCaseFiles();

const results: ValidationResult[] = files.map(validateFile);
const failed = results.some((r) => r.errors.length > 0);

if (json) {
  process.stdout.write(JSON.stringify({ ok: !failed, results }, null, 2) + '\n');
} else if (files.length === 0) {
  console.log('No test-design/**/test-cases.yaml files yet — nothing to validate.');
} else {
  for (const r of results) {
    const mark = r.errors.length > 0 ? 'FAIL' : 'ok  ';
    console.log(`${mark} ${r.file}`);
    for (const e of r.errors) console.log(`     error:   ${e}`);
    for (const w of r.warnings) console.log(`     warning: ${w}`);
  }
  const errorCount = results.reduce((n, r) => n + r.errors.length, 0);
  console.log(`\n${files.length} file(s), ${errorCount} error(s).`);
}

process.exitCode = failed ? 1 : 0;
