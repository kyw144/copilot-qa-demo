// Started by the MCP client: node mcp-servers/jira-mock/src/main.ts
import { log } from '../../shared/state.ts';
import { startJiraServer } from './server.ts';

startJiraServer().catch((e) => {
  log('jira-mock', `fatal: ${(e as Error).stack ?? String(e)}`);
  process.exit(1);
});
