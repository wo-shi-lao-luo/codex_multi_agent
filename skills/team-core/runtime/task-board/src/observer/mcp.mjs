/** Private stdio MCP server. Loading the tools does not register a session or bind a port. */
import { createInterface } from 'node:readline';
import { createObserver } from './controller.mjs';

const string = { type: 'string' };
const bool = { type: 'boolean' };
const choice = (...values) => ({ type: 'string', enum: values });
const object = (properties, required = []) => ({
  type: 'object', properties, required, additionalProperties: false,
});
// The host supplies the thread even when a Lead cannot inspect a Desktop session identifier.
const key = { projectRoot: string, sessionId: { ...string, description:
  'Optional cross-check only. Omit if unknown. The current host thread selects the session.' } };
const task = { taskId: string, title: string };
function tool(name, description, fields, required) {
  return { name, description, inputSchema: object({ ...key, ...fields },
    ['projectRoot', ...required]) };
}
const tools = [
  tool('ensure_view', 'Main Team session only. Start observation for authorized execution. '
    + 'If shouldOpen is true, request the supplied URL in this Desktop thread’s right panel once. '
    + 'No execution permission is granted. Respect user and project restrictions.', {
    ...task, projectName: string, sessionName: string, hostId: string, projectId: string,
    execution: bool, child: bool, coordinated: bool, existing: bool, reopen: bool, resume: bool,
    optOut: bool, presentation: choice('auto', 'manual', 'off'),
  }, ['taskId', 'title', 'projectName', 'sessionName', 'execution', 'child', 'coordinated', 'existing']),
  tool('report_view', 'Record the actual Desktop request outcome, not a human confirmation.',
    { outcome: choice('queued', 'opened', 'unknown', 'failed') }, ['outcome']),
  tool('report_task', 'Report a verified milestone using approved short public summaries only. '
    + 'No secrets, raw tool input, paths to read, or private reasoning.', {
    ...task, role: string, progress: string, next: string,
    status: choice('running', 'blocked', 'verify', 'manual', 'done', 'unknown'),
    manual: object({ start: string, action: string, expected: string, pending: string }),
    refs: { type: 'array', maxItems: 8, items: object({ label: string, preview: string }, ['label']) },
  }, ['taskId', 'title', 'role', 'status']),
  tool('stop_observing', 'Stop observation for this session until explicit resume. '
    + 'No change to task ownership or acceptance.', {}, []),
];

const controller = createObserver(process.argv[2]);
const send = payload => process.stdout.write(JSON.stringify({ jsonrpc: '2.0', ...payload }) + '\n');
const reply = (id, value, isError = false) => send({ id, result: {
  content: [{ type: 'text', text: JSON.stringify(value) }], isError,
} });

async function handle({ id, method, params }) {
  if (id == null) return;
  switch (method) {
    case 'initialize':
      return send({ id, result: { protocolVersion: params.protocolVersion, capabilities: { tools: {} },
        serverInfo: { name: 'team_observer', version: '1.0.0' } } });
    case 'ping': return send({ id, result: {} });
    case 'tools/list': return send({ id, result: { tools } });
    case 'tools/call': {
      const spec = tools.find(entry => entry.name === params?.name);
      const args = params?.arguments;
      try {
        if (!spec || !args || spec.inputSchema.required.some(field => !Object.hasOwn(args, field))) {
          throw new Error('Missing required arguments');
        }
        for (const [field, rule] of Object.entries(spec.inputSchema.properties)) {
          if (!Object.hasOwn(args, field)) continue;
          if ((rule.type === 'array' ? !Array.isArray(args[field]) : typeof args[field] !== rule.type)
            || (rule.enum && !rule.enum.includes(args[field]))) throw new Error('Invalid argument');
        }
        const thread = params._meta?.threadId ?? process.env.CODEX_THREAD_ID;
        if (!thread || (process.env.CODEX_THREAD_ID && process.env.CODEX_THREAD_ID !== thread)) {
          throw new Error('Missing or ambiguous host thread');
        }
        return reply(id, await controller.call(spec.name, { sessionId: thread, ...args }, thread));
      } catch {
        return reply(id, { reason: 'OBSERVER_UNAVAILABLE', shouldOpen: false,
          execution: 'check-existing-ownership' }, true);
      }
    }
    default: return send({ id, error: { code: -32601, message: 'Method not found' } });
  }
}

// Serial handling makes resume and explicit stop deterministic within a host connection.
try {
  for await (const line of createInterface({ input: process.stdin, crlfDelay: Infinity })) {
    try {
      if (Buffer.byteLength(line) > 128 * 1024) throw new Error('Oversized request');
      await handle(JSON.parse(line));
    } catch { send({ id: null, error: { code: -32700, message: 'Invalid request' } }); }
  }
} finally {
  controller.close();
}
