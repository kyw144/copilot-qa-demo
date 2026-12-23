// Started by the MCP client: node mcp-servers/tms-mock/src/main.ts
import { log } from '../../shared/state.ts';
import { startTmsServer } from './server.ts';

startTmsServer().catch((e) => {
  log('tms-mock', `fatal: ${(e as Error).stack ?? String(e)}`);
  process.exit(1);
});
