/** Exercise the actual stdio, HTTP and SQLite boundaries with no Desktop or real home. */
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { once } from 'node:events';
import { createInterface } from 'node:readline';
import test from 'node:test';
import { resolveBoardPolicy } from '../../packages/task-board/src/observer/policy.mjs';
import { legacySource } from '../../packages/task-board/src/observer/legacy.mjs';
import { initializeBoard, openBoard } from '../../packages/task-board/src/storage/index.mjs';
import { sessionLocation } from '../../packages/task-board/src/domain/session.mjs';
import { hash } from '../../packages/task-board/src/coordination/service.mjs';
import { invoke, secret } from './helpers.mjs';

const root = path.resolve(import.meta.dirname, '../../packages/task-board/src/observer');
const input = {
  sessionId: 'session-1', projectName: '演示', sessionName: '开发', title: '验证运费',
  taskId: 'shipping', execution: true, child: false, coordinated: false, existing: false,
};

// Display settings can only narrow consent and never weaken a real coordination gate.
test('observer policy keeps participation, presentation and execution independent', () => {
  const config = { enabled: true, presentation: 'auto' };
  assert.equal(resolveBoardPolicy(config, input).presentation, 'auto');
  for (const patch of [{ child: true }, { execution: false }, { optOut: true }]) {
    assert.equal(resolveBoardPolicy(config, { ...input, ...patch }).mode, 'off');
  }
  assert.equal(resolveBoardPolicy({ ...config, presentation: 'manual' }, input).presentation, 'manual');
  assert.equal(resolveBoardPolicy({ ...config, enabled: false }, input).mode, 'off');
  assert.equal(resolveBoardPolicy(config, { ...input, existing: true }).execution, 'legacy');
  assert.equal(resolveBoardPolicy(config, { ...input, coordinated: true,
    presentation: 'off' }).execution, 'coordinate');
});

function fixture(t) {
  const projectRoot = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'observer-')));
  const config = path.join(projectRoot, 'config.json');
  const home = path.join(projectRoot, 'private');
  fs.mkdirSync(home);
  fs.writeFileSync(config, JSON.stringify({ schema: 1, enabled: true, presentation: 'auto', home }));
  const children = [];
  t.after(async () => {
    for (const child of children) {
      if (child.exitCode === null && !child.signalCode) {
        const exited = once(child, 'exit');
        child.stdin.end();
        await exited;
      }
    }
    fs.rmSync(projectRoot, { recursive: true, force: true });
  });
  const connect = (hostThread = input.sessionId) => {
    const env = { ...process.env };
    delete env.CODEX_THREAD_ID;
    delete env.CODEX_SESSION_ID;
    const child = spawn(process.execPath, [path.join(root, 'mcp.mjs'), config],
      { env, cwd: projectRoot, windowsHide: true });
    children.push(child);
    child.stderr.on('data', chunk => process.stderr.write(chunk));
    const lines = createInterface({ input: child.stdout })[Symbol.asyncIterator]();
    let sequence = 0;
    return async (name, args = {}, expectError = false) => {
      const message = { id: ++sequence, jsonrpc: '2.0', method: 'tools/call',
        params: { name, _meta: { threadId: hostThread },
          arguments: { projectRoot, sessionId: input.sessionId, ...args } } };
      child.stdin.write(JSON.stringify(message) + '\n');
      const result = JSON.parse((await lines.next()).value).result;
      assert.equal(Boolean(result.isError), expectError, JSON.stringify(result));
      return JSON.parse(result.content[0].text);
    };
  };
  return { connect, projectRoot, config };
}

// A real panel must remain read-only, and queued presentation must survive retries and restarts.
test('cold start, duplicate ensure, evidence readback, explicit stop', { timeout: 15000 }, async t => {
  const { connect } = fixture(t);
  const call = connect();
  const view = await call('ensure_view', input);
  assert.equal(view.shouldOpen, true);
  assert.equal((await call('ensure_view', input)).shouldOpen, false);
  await call('report_view', { outcome: 'queued' });
  assert.equal((await connect()('ensure_view', input)).shouldOpen, false);
  const get = (part = '', opts) => fetch(view.url + part, opts);
  assert.equal((await get()).status, 200);
  assert.equal((await get('snapshot', { method: 'POST' })).status, 404);
  assert.equal((await get('snapshot', { headers: { origin: 'https://invalid.example' } })).status, 404);
  assert.equal((await get('events?bad=true')).status, 404);
  assert.equal((await get('api/manual-confirmation')).status, 404);
  await call('report_task', { taskId: input.taskId, title: input.title, status: 'verify', role: 'Lead',
    progress: '已验证', next: '复核', refs: [{ label: '报告', preview: '一项通过' }] });
  const state = await (await get('snapshot')).json();
  assert.equal(state.tasks[0].status, 'verify');
  assert.equal(state.tasks[0].refs[0].preview, '一项通过');
  assert.equal((await call('ensure_view', input)).connection, 'connected');
  await call('stop_observing');
  assert.notEqual((await get().catch(() => null))?.status, 200);
  assert.equal((await call('ensure_view', input)).reason, 'STOPPED');
  const resumed = await call('ensure_view', { ...input, resume: true });
  assert.equal(resumed.shouldOpen, true);
  assert.notEqual(resumed.url, view.url);
  assert.notEqual((await get().catch(() => null))?.status, 200);
});

// Real progress and a retained valid submission must show the work phase, then verification,
// without ever treating a stopped writer or a screen refresh as final acceptance.
test('coordinated observation preserves the reported phase and distinguishes a freeze from a blocker', async t => {
  const { projectRoot, connect } = fixture(t);
  const profile = { hostId: 'fixture', projectId: 'project', mainSessionId: input.sessionId,
    sessionName: '开发', projectName: '演示' };
  const binding = { projectRoot, ...sessionLocation(profile) };
  const leadToken = secret();
  const board = initializeBoard({ ...binding, sessionProfile: profile, leadId: 'lead',
    leadTokenHash: hash(leadToken) });
  const { generation } = board.metadata();
  board.close();
  let seq = 0;
  const update = async (operation, fields) => {
    const response = await invoke(projectRoot, binding.boardPath, operation, {
      generation, actorId: 'lead', operationId: 'phase-' + ++seq, leadToken, ...fields,
    }, { sessionKey: binding.sessionKey });
    assert.equal(response.code, 0, JSON.stringify(response.reply.error));
    return response.reply.result;
  };
  await update('register', { worker: { id: 'lead', role: 'lead', mode: 'lead-inline', capabilities: ['write'] } });
  const taskId = input.taskId;
  await update('sync-task', { action: 'prepare', contractApproved: true, task: {
    id: taskId, title: '核对运费', outcome: '检查运费', allowLeadInline: true,
    eligibleRoles: ['backend'], sourceRefs: ['docs/spec.md'], acceptanceRefs: ['docs/check.md'],
    scope: { read: [], write: [] },
  } });
  const owner = { taskId, workerId: 'lead', claimToken: secret() };
  const run = await update('sync-task', { ...owner, action: 'assign', taskRevision: 2, approvalRevision: 2 });
  const report = { ...owner, assignmentId: run.assignment.id };
  await update('sync-task', { ...report, action: 'report', taskRevision: 3, phase: 'retest',
    progress: '已核对运费', nextCheckpoint: '确认边界' });
  const view = await connect()('ensure_view', { ...input, hostId: 'fixture', projectId: 'project', existing: true });
  const card = async () => (await (await fetch(view.url + 'snapshot')).json()).tasks[0];
  const active = await card();
  assert.equal(active.progress, '复测 · 已核对运费');
  assert.equal(active.next, '确认边界');
  await update('lead-inline-report', { ...report, action: 'submit', taskRevision: 4,
    writesStopped: true, processStopped: true, evidenceRefs: ['fixture/accepted-input'], inputRevision: 'test-v1' });
  assert.equal((await card()).status, 'verify');
});

// The legacy database remains authoritative, even if a task report incorrectly claims success.
async function verifyLegacyLifecycle(t, startEarly) {
  const { connect, projectRoot } = fixture(t);
  const call = connect();
  const request = { ...input, hostId: 'fixture', projectId: 'project', coordinated: true };
  const early = startEarly && await call('ensure_view', request);
  if (early) assert.equal(early.execution, 'coordinate');
  const profile = { hostId: 'fixture', projectId: 'project', mainSessionId: input.sessionId,
    sessionName: '开发', projectName: '演示' };
  const binding = { projectRoot, ...sessionLocation(profile) };
  const leadToken = secret();
  const board = initializeBoard({ ...binding, sessionProfile: profile, leadId: 'lead',
    leadTokenHash: hash(leadToken) });
  const { generation } = board.metadata();
  board.close();
  const added = await invoke(projectRoot, binding.boardPath, 'add', {
    generation, actorId: 'lead', operationId: 'test-legacy', leadToken, task: {
      id: input.taskId, title: '存量任务', outcome: '检查运费',
      sourceRefs: ['docs/spec.md'], acceptanceRefs: ['docs/check.md'], eligibleRoles: ['backend'],
      scope: { read: [], write: [] }, resources: [], dependencies: [],
    },
  }, { sessionKey: binding.sessionKey });
  assert.equal(added.code, 0, JSON.stringify(added.reply));
  function retained() {
    const old = openBoard({ ...binding, readOnly: true });
    try { return old.snapshot(); } finally { old.close(); }
  }
  const before = retained();
  const read = legacySource({ ...input, projectRoot, hostId: 'fixture', projectId: 'project' });
  assert.equal(read().tasks[0].id, input.taskId);
  const panel = early || await call('ensure_view', request);
  if (!early) assert.equal(panel.execution, 'legacy');
  const result = await call('report_task', {
    taskId: input.taskId, role: 'lead', title: '不能覆盖', status: 'done',
  });
  assert.equal(result.reason, 'LEGACY_AUTHORITY');
  const view = await (await fetch(panel.url + 'snapshot')).json();
  assert.equal(view.tasks.length, 1);
  assert.equal(view.tasks[0].title, '存量任务');
  assert.notEqual(view.tasks[0].status, 'done');
  assert.ok(!JSON.stringify(view).includes(leadToken));
  assert.deepEqual(retained(), before);
  const canceled = await invoke(projectRoot, binding.boardPath, 'cancel', {
    generation, actorId: 'lead', operationId: 'cancel-legacy', leadToken,
    taskId: input.taskId, taskRevision: added.reply.result.task.taskRevision, reason: 'Fixture retired',
  }, { sessionKey: binding.sessionKey });
  assert.equal(canceled.code, 0);
  const after = await (await fetch(panel.url + 'snapshot')).json();
  assert.deepEqual(after.tasks, []);
}

// Existing coordination is read-only and its terminal decisions supersede task summaries.
test('existing legacy preview cannot accept or duplicate a task', t => verifyLegacyLifecycle(t, false));
// Watching before claiming must pick up the later claim and cancellation without another ensure.
test('watch before claim follows newly created legacy authority', t => verifyLegacyLifecycle(t, true));

// A sibling board requires an exact identity, but must not turn a new solo task into legacy work.
test('other session in this project never captures a new direct task or opens twice', async t => {
  const { connect, projectRoot } = fixture(t);
  const identity = { hostId: 'fixture', projectId: 'project' };
  const profile = { ...identity, mainSessionId: 'other', sessionName: '其他', projectName: '演示' };
  const board = initializeBoard({ projectRoot, ...sessionLocation(profile), sessionProfile: profile,
    leadId: 'lead', leadTokenHash: hash(secret()) });
  board.close();

  const call = connect();
  const unbound = await call('ensure_view', { ...input, presentation: 'manual' });
  assert.equal(unbound.reason, 'RECONCILE_EXISTING_BINDING');
  const request = { ...input, ...identity };
  const view = await call('ensure_view', request);
  assert.equal(view.execution, 'direct');
  assert.equal(view.shouldOpen, true);
  const snapshot = await (await fetch(view.url + 'snapshot')).json();
  assert.deepEqual(snapshot.tasks.map(item => item.id), [input.taskId]);
  assert.equal((await call('ensure_view', request)).shouldOpen, false);
});

// Only the thread ID from the transport and the host launch directory can select a view.
test('missing/mismatched host metadata and alternate project roots fail closed', async t => {
  const { connect, projectRoot } = fixture(t);
  for (const thread of [null, 'other-thread']) {
    const failure = await connect(thread)('ensure_view', input, true);
    assert.equal(failure.shouldOpen, false);
  }
  const call = connect();
  await call('ensure_view', { ...input, projectRoot: path.dirname(projectRoot) }, true);
  await call('stop_observing', { sessionId: 'other-thread' }, true);
  // A Lead without the raw ID can let the host bind its own session, never a guessed ID.
  assert.equal((await call('ensure_view', { ...input, sessionId: undefined })).shouldOpen, true);
  assert.equal((await call('ensure_view', input)).shouldOpen, false);
});

// Closed, manual, child and fallback paths must never create an unsolicited presentation.
test('manual presentation, project restrictions and revocation', { timeout: 15000 }, async t => {
  const { connect, config } = fixture(t);
  const call = connect();
  for (const patch of [{ execution: false }, { child: true }, { presentation: 'off' }]) {
    assert.equal((await call('ensure_view', { ...input, ...patch })).url, undefined);
  }
  assert.equal((await call('ensure_view', { ...input, presentation: 'manual' })).shouldOpen, false);
  const result = await call('ensure_view', { ...input, presentation: 'manual', reopen: true });
  assert.equal(result.shouldOpen, true);
  fs.unlinkSync(config);
  assert.notEqual((await fetch(result.url).catch(() => null))?.status, 200);
});
