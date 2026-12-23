// npm run design:review -- SCRUM-12                 prints the review table (Markdown) for the chat
// npm run design:csv -- SCRUM-12 [--semicolon]       writes test-design/SCRUM-12/test-cases.csv
// The YAML stays the source: edit it, not the CSV. Use --semicolon if Excel shows everything in one
// column (it splits on your region's list separator).
import { writeFileSync } from 'node:fs';
import { dirname, join, relative } from 'node:path';
import { REPO_ROOT } from './lib/test-case-file.ts';
import { designFile, loadDesign, reviewTable, toCsv } from './lib/design-review.ts';

const args = process.argv.slice(2);
const key = args.find((a) => !a.startsWith('--'));
if (!key) {
  console.error('Usage: npm run design:review -- <JIRA-KEY>   or   npm run design:csv -- <JIRA-KEY> [--semicolon]');
  process.exit(1);
}

try {
  const doc = loadDesign(key);
  if (args.includes('--csv')) {
    const out = join(dirname(designFile(key)), 'test-cases.csv');
    writeFileSync(out, toCsv(doc, args.includes('--semicolon') ? ';' : ','), 'utf8');
    console.log(`Wrote ${relative(REPO_ROOT, out).replaceAll('\\', '/')} (${doc.cases.length} cases). Edit the YAML, not the CSV: the CSV is regenerated from it.`);
  } else {
    console.log(reviewTable(doc));
  }
} catch (error) {
  console.error((error as Error).message);
  process.exit(1);
}
