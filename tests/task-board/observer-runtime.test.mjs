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
  const { connect, update, report, taskId } = await runningBoard(t);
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

/** Keep the CLI, observer and panel on one disposable session with an actual reservation. */
async function runningBoard(t) {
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
    scope: { read: [], write: ['src/shared'] },
  } });
  const owner = { taskId, workerId: 'lead', claimToken: secret() };
  const run = await update('sync-task', { ...owner, action: 'assign', taskRevision: 2, approvalRevision: 2 });
  const report = { ...owner, assignmentId: run.assignment.id };
  await update('sync-task', { ...report, action: 'report', taskRevision: 3, phase: 'retest',
    progress: '已核对运费', nextCheckpoint: '确认边界' });
  return { connect, update, report, taskId };
}

// Another task cannot take over a solo route. A canceled writer still blocks its path until release.
test('unrelated work stays direct and canceled reservations stay visible until release', async t => {
  const { connect, update, taskId } = await runningBoard(t);
  const call = connect();
  const ensure = (taskId, flags = {}) => call('ensure_view',
    { ...input, hostId: 'fixture', projectId: 'project', taskId, ...flags });
  const view = await ensure(taskId, { existing: true });
  const cards = async () => (await (await fetch(view.url + 'snapshot')).json()).tasks;
  const state = async id => (await cards()).find(row => row.id === id)?.status;
  const solo = await ensure('unrelated');
  assert.equal(solo.execution, 'direct');
  assert.equal(solo.checkReservations, true);
  assert.equal(await state(taskId), 'running');
  await update('cancel', { taskId, taskRevision: 4, reason: 'Isolated cancellation' });
  assert.equal((await ensure('after-cancel')).checkReservations, true);
  assert.equal(await state(taskId), 'releasing');

  const next = 'follow-up';
  const slots = [{ role: 'backend' }];
  await update('sync-task', { action: 'prepare', contractApproved: true, task: {
    id: next, title: 'Use shared file', outcome: 'Verify approvals', eligibleRoles: ['backend'],
    scope: { read: [], write: ['src/shared'] }, sourceRefs: ['docs/spec.md'], acceptanceRefs: ['docs/check.md'],
  } });
  const plan = () => update('schedule', { taskIds: [next], slots });
  // Each public reader must agree on the same task at the same point in the lifecycle.
  async function expectStage(expected) {
    assert.equal(await state(next), expected);
    assert.equal((await update('show', { taskId: next })).task.dispatchState, expected);
    const status = await update('status', {});
    assert.equal(status.tasks.find(row => row.id === next).dispatchState, expected);
  }
  assert.equal((await plan()).blocked[0]?.reason, 'SCOPE_CONFLICT');
  await expectStage('blocked');

  const after = await update('show', { taskId });
  await update('release', { taskId, taskRevision: after.task.taskRevision,
    writesStopped: true, processStopped: true });
  assert.equal(await state(taskId), undefined);
  assert.equal((await ensure(taskId)).execution, 'legacy', 'No resurrection by ID reuse');
  const preview = await plan();
  assert.equal(preview.selected[0].id, next);
  await expectStage('queued');

  const evidenceRefs = ['fixture/host'];
  const invite = { taskId: next, attemptId: 'dispatch', role: 'backend', evidenceRefs };
  await update('dispatch-next', { ...invite, slots, slot: 0, expectedRevision: preview.revision });
  await expectStage('dispatched');
  assert.equal((await ensure('independent')).checkReservations, true);
  await update('record-dispatch', { ...invite, status: 'unknown',
    capacityObservation: { available: null, evidenceRefs } });
  await expectStage('blocked');
  await update('record-dispatch', { ...invite, status: 'failed',
    capacityObservation: { available: false, evidenceRefs } });
  await expectStage('queued');
});

// A coordinated request alone is not an allocation. Only the Board can complete this task.
test('observation before dispatch cannot claim progress or success', async t => {
  const { connect } = fixture(t);
  const call = connect();
  const request = { ...input, hostId: 'fixture', projectId: 'project', coordinated: true };
  const view = await call('ensure_view', request);
  const card = async () => (await (await fetch(view.url + 'snapshot')).json()).tasks[0];
  assert.equal((await card()).status, 'queued');
  const early = { taskId: input.taskId, role: 'lead', title: 'Unverified', status: 'done' };
  assert.equal((await call('report_task', early)).changed, false);
  assert.equal((await card()).status, 'queued');
  // After a restart, a verified switch back to direct work clears only the unused placeholder.
  const restarted = connect();
  const direct = await restarted('ensure_view', { ...request, coordinated: false });
  assert.equal(direct.execution, 'direct');
  assert.equal((await restarted('report_task', early)).changed, true);
  assert.equal((await card()).status, 'done');
});

// An unclaimed invitation still holds a destination after cancel. Reopen from a fresh MCP
// process and check that the hold disappears only after the original attempt is reconciled.
test('cancel before claim keeps pending dispatch visible across observer restart', async t => {
  const { connect, update } = await runningBoard(t);
  const role = 'team-tester';
  const evidenceRefs = ['fixture/receipt'];
  const taskId = 'pending';
  for (const id of [taskId, 'later']) {
    await update('sync-task', { action: 'prepare', contractApproved: true, task: {
      id, title: id, outcome: 'Shared database', eligibleRoles: [role],
      scope: { read: [], write: [] }, sourceRefs: evidenceRefs, acceptanceRefs: evidenceRefs,
      resources: [{ kind: 'resource', key: 'sandbox', mode: 'exclusive' }],
    } });
  }
  const slots = [{ role }];
  const attempt = { role, taskId, attemptId: 'pending-dispatch', evidenceRefs };
  const plan = async id => update('schedule', { taskIds: [id], slots });
  const request = { ...input, hostId: 'fixture', projectId: 'project', taskId, existing: true };
  const view = await connect()('ensure_view', request);
  await update('dispatch-next', { ...attempt, slots, taskIds: [taskId], slot: 0,
    expectedRevision: (await plan(taskId)).revision });
  await update('cancel', { taskId, taskRevision: 2, reason: 'Canceled before claim' });
  assert.equal((await plan('later')).blocked[0].reason, 'SCOPE_CONFLICT');
  const show = async () => (await update('show', { taskId })).task;
  const held = async () => (await (await fetch(view.url + 'snapshot')).json()).tasks.find(x => x.id === taskId);
  assert.equal((await held())?.status, 'releasing');
  const second = await connect()('ensure_view', { ...request, reopen: true });
  const fresh = async () => (await (await fetch(second.url + 'snapshot')).json()).tasks.find(x => x.id === taskId);
  assert.equal((await fresh())?.status, 'releasing');
  assert.equal((await show()).dispatchReason, 'PENDING_DISPATCH');
  await update('record-dispatch', { ...attempt, status: 'failed',
    capacityObservation: { available: false, evidenceRefs } });
  assert.equal(await fresh(), undefined);
  assert.equal((await plan('later')).selected[0].id, 'later');
});

// An intent from the old API cannot authorize a managed claim or appear as a confirmed invitation.
test('a legacy intent without a selection is never a managed dispatch', async t => {
  const { update } = await runningBoard(t);
  const taskId = 'historical';
  const role = 'team-tester';
  const evidenceRefs = ['fixture/log'];
  await update('sync-task', { action: 'prepare', contractApproved: true, task: {
    id: taskId, title: taskId, outcome: 'Check', eligibleRoles: [role],
    scope: { read: [], write: [] }, sourceRefs: evidenceRefs, acceptanceRefs: evidenceRefs,
  } });
  await update('record-dispatch', { taskId, role, attemptId: 'manual', status: 'planned',
    capacityObservation: { available: true, evidenceRefs }, evidenceRefs });
  assert.equal((await update('show', { taskId })).task.dispatchState, 'blocked');
});
