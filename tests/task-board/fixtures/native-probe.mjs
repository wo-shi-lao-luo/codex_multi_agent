/** Exercise the native app-server with disposable Codex configuration and pre-vetted local hooks. */
import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import { once } from 'node:events';
import { appendFileSync, existsSync, readFileSync } from 'node:fs';
import { appendFile, mkdir, writeFile } from 'node:fs/promises';
import { join, normalize } from 'node:path';
import { createInterface } from 'node:readline';
import { fileURLToPath } from 'node:url';

const here = fileURLToPath(import.meta.url);
const productHook = new URL('../../../packages/task-board/src/observer/hook.mjs', import.meta.url);
const events = ['UserPromptSubmit', 'SubagentStart', 'SubagentStop', 'PostToolUse',
  'Stop', 'Interrupt', 'SessionEnd'];

export function makeHookTrace(root) {
  const file = join(root, 'hooks.ndjson');
  return () => existsSync(file)
    ? readFileSync(file, 'utf8').trim().split('\n').map(line => JSON.parse(line))
    : [];
}

/** Record only native timing/identity and forward the original hook within the fixture boundary. */
function traceHook(root, configPath) {
  const input = readFileSync(0, 'utf8');
  const event = JSON.parse(input);
  const item = {
    name: event.hook_event_name, session: event.session_id, turn: event.turn_id,
    agent: event.agent_id, tool: event.tool_name, call: event.tool_use_id, at: Date.now(),
  };
  const actor = event.last_assistant_message?.match(/^NATIVE RESULT ([ABC])$/)?.[1];
  if (actor) item.actor = actor;
  const file = join(root, 'hooks.ndjson');
  appendFileSync(file, `${JSON.stringify({ phase: 'input', ...item })}\n`);
  const output = spawnSync(process.execPath, [fileURLToPath(productHook), configPath], {
    input, encoding: 'utf8', timeout: 2000, windowsHide: true,
  });
  assert.ifError(output.error);
  assert.equal(output.status, 0, output.stderr);
  if (output.stdout) {
    const result = JSON.parse(output.stdout);
    appendFileSync(file, `${JSON.stringify({ phase: 'output', ...item, at: Date.now(),
      signal: Boolean(result.hookSpecificOutput?.additionalContext), decision: result.decision })}\n`);
    process.stdout.write(output.stdout);
  }
}

/** Only the binary search path and OS necessities cross into the isolated client environment. */
function childEnvironment(home, root) {
  const scratch = join(root, 'tmp');
  const env = { CODEX_HOME: home, TMPDIR: scratch, TEMP: scratch, TMP: scratch,
    CODEX_TEAM_FIXTURE_KEY: 'synthetic-loopback-key', NO_PROXY: '127.0.0.1' };
  const allowed = /^(Path|SystemRoot|WINDIR|COMSPEC|PATHEXT|SYSTEMDRIVE|USERPROFILE)$/i;
  for (const [key, value] of Object.entries(process.env)) {
    if (allowed.test(key)) env[key] = value;
  }
  return env;
}

function appServer(codex, cwd, env) {
  const child = spawn(codex, ['app-server'], {
    cwd, env, stdio: ['pipe', 'pipe', 'pipe'], windowsHide: true,
  });
  const events = [];
  const pending = new Map();
  let sequence = 0;
  let stderr = '';
  let startupError;
  child.stderr.on('data', data => { stderr = (stderr + data).slice(-3500); });
  child.on('error', error => { startupError = error; });
  child.stdin.on('error', error => { startupError = error; });
  const closed = once(child, 'close').catch(() => []);
  const lines = createInterface({ input: child.stdout });
  lines.on('line', line => {
    let message;
    try { message = JSON.parse(line); } catch { return; }
    if (!message.method && pending.has(message.id)) {
      pending.get(message.id)(message);
      pending.delete(message.id);
      return;
    }
    events.push(message);
  });

  async function request(method, params) {
    if (startupError) throw startupError;
    const id = ++sequence;
    const reply = new Promise(resolve => pending.set(id, resolve));
    child.stdin.write(`${JSON.stringify({ id, method, params })}\n`);
    const message = await Promise.race([
      reply, closed.then(() => { throw startupError ?? new Error(`Codex exited: ${stderr}`); }),
    ]);
    assert.ifError(message.error && new Error(`${method}: ${JSON.stringify(message.error)}`));
    return message.result;
  }

  return {
    cwd, events, request, diagnostics: () => stderr,
    async initialize() {
      await request('initialize', { clientInfo: { name: 'kit_native_probe', version: '1' },
        capabilities: { experimentalApi: true },
      });
      child.stdin.write('{"method":"initialized"}\n');
    },
    async close() {
      child.stdin.end();
      const timeout = setTimeout(() => child.kill(), 1000);
      await closed;
      clearTimeout(timeout);
      lines.close();
    },
  };
}

export async function openNative(codex, { root, project, home, configPath, url }) {
  await mkdir(join(root, 'tmp'));
  const configuration = join(home, 'config.toml');
  await writeFile(configuration, `
model = "gpt-5.4"
model_provider = "fixture"
approval_policy = "never"
sandbox_mode = "read-only"
web_search = "disabled"
check_for_update_on_startup = false
project_doc_max_bytes = 0
[analytics]
enabled = false
[feedback]
enabled = false
[features]
multi_agent = true
[model_providers.fixture]
name = "Local test fixture"
base_url = "${url}"
wire_api = "responses"
env_key = "CODEX_TEAM_FIXTURE_KEY"
request_max_retries = 0
stream_max_retries = 0
[agents]
max_threads = 2
max_depth = 1
`);
  // These paths are generated by this test. Quote each for the platform's hook shell.
  const windows = process.platform === 'win32';
  const quote = value => "'" + value.replaceAll("'", windows ? "''" : "'\"'\"'") + "'";
  const command = (windows ? '& ' : '') +
    [process.execPath, here, 'hook', root, configPath].map(quote).join(' ');
  const hooks = Object.fromEntries(events.map(name => [name, [{
    hooks: [{ type: 'command', command, timeout: ['Interrupt', 'SessionEnd'].includes(name) ? 3 : 15 }],
  }]]));
  const hookFile = join(home, 'hooks.json');
  await writeFile(hookFile, JSON.stringify({ hooks }));
  const env = childEnvironment(home, root);
  const lookup = appServer(codex, project, env);
  try {
    await lookup.initialize();
    const listed = await lookup.request('hooks/list', { cwds: [project] });
    const ownHooks = listed.data[0].hooks;
    assert.equal(ownHooks.length, events.length, 'Expected only the disposable fixture hooks');
    assert.ok(ownHooks.every(hook =>
      hook.key && hook.currentHash && normalize(hook.sourcePath) === normalize(hookFile)));
    // Persist trust for these exact fixture definitions only, in the disposable Codex home.
    const state = ownHooks.map(hook =>
      `[hooks.state.${JSON.stringify(hook.key)}]\ntrusted_hash = ${JSON.stringify(hook.currentHash)}\n`);
    await appendFile(configuration, state.join('\n'));
  } finally {
    await lookup.close();
  }
  const server = appServer(codex, project, env);
  try {
    await server.initialize();
    return server;
  } catch (error) {
    await server.close();
    throw error;
  }
}

if (process.argv[2] === 'hook') traceHook(process.argv[3], process.argv[4]);
