// Mock test management MCP server (stdio).
// It exposes a subset of the tools of Qase's official MCP server (@qase/mcp-server 3.4.x) with the
// same names and parameters, so the agents and skills work unchanged when the real server is
// configured under the same name ("tms") with a free Qase account.
// Data: .demo-state/tms.json, seeded from mock-data/tms/seed.json.

import { join } from 'node:path';
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { z } from 'zod';
import { REPO_ROOT, errorResult, jsonResult, log, stateDir } from '../../shared/state.ts';
import { ENTITIES, SYSTEM_FIELDS, TmsStore, type CaseInput, type CasePatch, type Entity } from './store.ts';

const NAME = 'tms-mock';

const values = (field: keyof typeof SYSTEM_FIELDS) => Object.values(SYSTEM_FIELDS[field]).join(', ');
const labelOrId = (field: keyof typeof SYSTEM_FIELDS) =>
  z.union([z.string(), z.number()]).transform(String).optional().describe(`Label or numeric id: ${values(field)}.`);

const step = z.object({
  action: z.string().min(1),
  expected_result: z.string().optional(),
  data: z.string().optional().describe('Input data for this step.'),
});

const caseFields = {
  description: z.string().optional(),
  preconditions: z.string().optional(),
  postconditions: z.string().optional(),
  severity: labelOrId('severity'),
  priority: labelOrId('priority'),
  type: labelOrId('type'),
  layer: labelOrId('layer'),
  behavior: labelOrId('behavior'),
  automation: labelOrId('automation'),
  status: labelOrId('status'),
  suite_id: z.number().int().nullable().optional().describe('Suite to put the case in; omit for the project root.'),
  steps: z.array(step).optional().describe('Classic steps. On update, replaces all steps.'),
  tags: z.array(z.string()).optional(),
};

export function createTmsServer(store: TmsStore): McpServer {
  const server = new McpServer(
    { name: NAME, version: '0.1.0', title: 'Test management (mock of the Qase MCP server)' },
    {
      instructions: [
        'Mock test management system for the fictional Acme Shop, speaking a subset of the Qase MCP tools.',
        'Project code: SHOPQA. A case is referred to as <CODE>-<id>, e.g. SHOPQA-7.',
        'Start with qase_project_context to see the suite tree; create missing suites one level at a time with parent_id.',
        'Use qase_case_bulk_create for several cases (all-or-nothing, ids returned in submission order) and qase_case_update to change one.',
        'Enum fields accept a label or a numeric id.',
      ].join(' '),
    },
  );

  const code = z.string().describe('Project code, e.g. SHOPQA.');
  const entity = z.enum(ENTITIES as [Entity, ...Entity[]]);

  const safely = <A>(fn: (args: A) => unknown) => async (args: A) => {
    try {
      return jsonResult(fn(args));
    } catch (e) {
      return errorResult((e as Error).message);
    }
  };

  server.registerTool(
    'qase_project_context',
    {
      title: 'Project context',
      description: 'Project details, suite tree (with paths), users and the allowed values of system fields in one call. Recommended first call.',
      inputSchema: { code, full: z.boolean().optional() },
      annotations: { readOnlyHint: true, openWorldHint: false },
    },
    safely(({ code }: { code: string }) => store.projectContext(code)),
  );

  server.registerTool(
    'qase_list',
    {
      title: 'List records',
      description: 'One page of records of one type, newest first. Page with offset = next_offset (null on the last page). fields: ["*"] returns everything.',
      inputSchema: {
        entity,
        code: code.optional().describe('Project code; required for suite, case and run.'),
        filters: z.record(z.string(), z.unknown()).optional().describe('case: search, suite_id, priority, severity, type, layer, behavior, status, automation; suite: search; run: search, status.'),
        order: z.enum(['newest', 'oldest']).optional(),
        limit: z.number().int().min(1).max(100).optional(),
        offset: z.number().int().min(0).optional(),
        fields: z.array(z.string()).optional(),
      },
      annotations: { readOnlyHint: true, openWorldHint: false },
    },
    safely(({ entity, ...opts }: { entity: Entity; code?: string; filters?: Record<string, unknown>; order?: 'newest' | 'oldest'; limit?: number; offset?: number; fields?: string[] }) =>
      store.list(entity, opts)),
  );

  server.registerTool(
    'qase_get',
    {
      title: 'Get record',
      description: 'Get one project, suite, case or run by id (cases also by SHOPQA-7). fields: ["*"] for all fields.',
      inputSchema: {
        entity,
        code: code.optional().describe('Project code; required for suite, case and run.'),
        id: z.union([z.number(), z.string()]),
        fields: z.array(z.string()).optional(),
      },
      annotations: { readOnlyHint: true, openWorldHint: false },
    },
    safely(({ entity, code, id, fields }: { entity: Entity; code?: string; id: number | string; fields?: string[] }) => store.get(entity, id, code, fields)),
  );

  server.registerTool(
    'qase_suite_create',
    {
      title: 'Create suite',
      description: 'Create a test suite; parent_id nests it under another suite.',
      inputSchema: {
        code,
        title: z.string().min(1).max(255),
        description: z.string().optional(),
        preconditions: z.string().optional(),
        parent_id: z.number().int().nullable().optional(),
      },
      annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: false },
    },
    safely(({ code, ...input }: { code: string; title: string; description?: string; preconditions?: string; parent_id?: number | null }) =>
      store.createSuite(code, input)),
  );

  server.registerTool(
    'qase_case_create',
    {
      title: 'Create case',
      description: 'Create one test case.',
      inputSchema: { code, title: z.string().min(1).max(255), ...caseFields },
      annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: false },
    },
    safely(({ code, ...input }: { code: string } & CaseInput) => store.createCase(code, input)),
  );

  server.registerTool(
    'qase_case_bulk_create',
    {
      title: 'Create cases (bulk)',
      description: 'Create up to 100 test cases in one request. One invalid case rejects the whole batch. Returns the ids in submission order.',
      inputSchema: {
        code,
        cases: z.array(z.object({ title: z.string().min(1).max(255), ...caseFields })).min(1).max(100),
      },
      annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: false },
    },
    safely(({ code, cases }: { code: string; cases: CaseInput[] }) => store.createCases(code, cases)),
  );

  server.registerTool(
    'qase_case_update',
    {
      title: 'Update case',
      description: 'Change an existing case by id. Only the fields passed are changed; a call with nothing to change is refused.',
      inputSchema: { code, id: z.union([z.number(), z.string()]), title: z.string().min(1).max(255).optional(), ...caseFields },
      annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: true, openWorldHint: false },
    },
    safely(({ code, id, ...patch }: { code: string; id: number | string } & CasePatch) => store.updateCase(code, id, patch)),
  );

  server.registerTool(
    'qase_run_create',
    {
      title: 'Create test run',
      description: 'Create a test run with the given case ids.',
      inputSchema: {
        code,
        title: z.string().min(1).max(255),
        description: z.string().optional(),
        cases: z.array(z.number().int()).optional(),
        tags: z.array(z.string()).optional(),
      },
      annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: false },
    },
    safely(({ code, ...input }: { code: string; title: string; description?: string; cases?: number[]; tags?: string[] }) =>
      store.createRun(code, input)),
  );

  return server;
}

export async function startTmsServer(): Promise<void> {
  const store = new TmsStore({
    stateFile: join(stateDir(), 'tms.json'),
    seedFile: process.env.TMS_MOCK_SEED ?? join(REPO_ROOT, 'mock-data', 'tms', 'seed.json'),
    author: process.env.TMS_MOCK_USER,
  });
  await createTmsServer(store).connect(new StdioServerTransport());
  log(NAME, `ready: state in ${stateDir()}`);
}
