// npm run design:init -- SCRUM-12
// Creates test-design/SCRUM-12/ so an agent can write analysis.md and test-cases.yaml into it.
import { initDesign } from './lib/init-design.ts';

const [key] = process.argv.slice(2);
if (!key) {
  console.error('Usage: npm run design:init -- <JIRA-KEY>   (for example SCRUM-12)');
  process.exit(1);
}

try {
  const result = initDesign(key);
  console.log(`${result.created ? 'Created' : 'Already there:'} test-design/${result.key}/`);
  console.log(`Write test-design/${result.key}/analysis.md and test-design/${result.key}/test-cases.yaml into it.`);
} catch (error) {
  console.error((error as Error).message);
  process.exit(1);
}
