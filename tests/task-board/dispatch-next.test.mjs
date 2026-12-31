/** Coordinate the host handoff using real operation receipts and a disposable SQLite database. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { fixture, invite, secret, assertRedacted } from './helpers.mjs';

const role = 'team-tester';
const slots = [{ role }, { role }];
const evidenceRefs = ['host/probe'];
const available = { available: true, evidenceRefs };

async function scenario(t) {
  const f = await fixture(t);
  for (const id of ['one', 'two']) {
    await f.ok('sync-task', { action: 'prepare', contractApproved: true, task: {
      id, title: id, outcome: id, scope: { read: [], write: [] }, eligibleRoles: [role],
      sourceRefs: ['fixture/scope'], acceptanceRefs: ['fixture/receipt'],
    } });
  }
  const schedule = (await f.ok('schedule', { slots })).result;
  const attempt = { slots, taskId: 'one', role, slot: 0, attemptId: 'first',
    operationId: 'first-operation', expectedRevision: schedule.revision, evidenceRefs };
  return { f, attempt };
}

async function observe(f, id, agentId = id, assignedRole = role) {
  const workerToken = secret();
  await f.ok('register', { worker: { id, hostId: 'host', role: assignedRole, mode: 'direct',
    capabilities: ['write'], workerToken, principal: { hostId: 'host', agentId, evidenceRefs } } });
  f.workers[id] = workerToken;
}

// A new delegated package cannot fall back to manual claim, even with a valid grant.
test('a prepared delegation requires a managed invitation for every claim transport', async t => {
  const { f } = await scenario(t);
  await observe(f, 'worker');
  await f.grant('worker', 'one');
  assert.equal((await f.claim('worker', 'one')).reply.error?.code, 'RECOVERY_REQUIRED');
  assert.deepEqual((await f.ok('ready')).result.tasks, []);
  const request = { workerId: 'worker', taskId: 'one', taskRevision: 2,
    approvalRevision: 2, claimToken: secret() };
  for (const op of ['assign', 'sync-task']) {
    const result = await f.raw(op, op === 'assign' ? request : { ...request, action: 'assign' });
    assert.equal(result.reply.error?.code, 'RECOVERY_REQUIRED');
  }
  // Falling back to the raw creation API on an adopted board must preserve the same policy.
  await f.task('compat', 'src/compat', [], role);
  await f.grant('worker', 'compat');
  assert.equal((await f.claim('worker', 'compat')).reply.error?.code, 'RECOVERY_REQUIRED');
  assert.deepEqual((await f.ok('inspect')).result.assignments, []);
});

// A plan can issue one invitation only. A stale caller or retried receipt must not start a duplicate.
test('dispatch-next records one current intent, no claim, no replay or stale second start', async t => {
  const { f, attempt } = await scenario(t);
  const a = await f.ok('dispatch-next', attempt);
  assert.equal(a.result.attempt.status, 'planned');
  assert.equal(a.result.selection.id, 'one');
  assert.equal(a.result.selection.action, 'spawn');
  const waiting = (await f.ok('schedule', { slots })).result;
  assert.deepEqual(waiting.selected.map(x => x.id), ['two']);
  assert.equal(waiting.pending[0].attemptId, 'first');
  const before = (await f.ok('inspect')).result;
  assert.deepEqual(before.assignments, []);
  assert.deepEqual(before.workers, []);
  assert.equal((await f.raw('dispatch-next', attempt)).reply.error.code, 'CONFLICT');
  const second = { ...attempt, taskId: 'two', operationId: 'second-operation', attemptId: 'other' };
  assert.equal((await f.raw('dispatch-next', second)).reply.error.code, 'CONFLICT');
  assert.equal((await f.raw('dispatch-next', { ...second, expectedRevision: waiting.revision,
    role: 'wrong' })).reply.error.code, 'CONFLICT');
  assert.deepEqual((await f.ok('inspect')).result, before);
});

// Timing out is not proof of failure. The original task stays held until explicit reconciliation.
test('unresolved intent cannot move to another role or task, confirmed failure frees it', async t => {
  const { f, attempt } = await scenario(t);
  await f.ok('dispatch-next', attempt);
  const uncertain = { role, taskId: 'one', attemptId: 'first', status: 'unknown',
    capacityObservation: { available: null, evidenceRefs }, evidenceRefs };
  await f.ok('record-dispatch', uncertain);
  await observe(f, 'existing');
  const blocked = (await f.ok('schedule', { taskIds: ['two'],
    slots: [{ role, workerId: 'existing' }] })).result;
  assert.deepEqual(blocked.selected, []);
  assert.equal(blocked.deferred[0].reason, 'dispatch-unresolved');
  assert.equal((await f.ok('schedule', { slots })).result.selected.length, 0);
  const failure = { ...uncertain, status: 'failed', capacityObservation: { available: false, evidenceRefs } };
  for (const patch of [{ role: 'team-architect' }, { taskId: 'two' }, { taskId: undefined }]) {
    assert.equal((await f.raw('record-dispatch', { ...failure, ...patch })).reply.error.code, 'CONFLICT');
  }
  await f.ok('record-dispatch', failure);
  assert.equal((await f.ok('schedule', { slots })).result.selected.length, 2);
});

// The actual authenticated executor must match the handoff, even with a valid alternative grant.
test('host observation does not grant ownership; only the confirmed worker can claim', async t => {
  const { f, attempt } = await scenario(t);
  await f.ok('dispatch-next', attempt);
  const known = { role, taskId: 'one', attemptId: 'first', status: 'known', hostId: 'host',
    workerId: 'worker', capacityObservation: available, evidenceRefs };
  assert.equal((await f.raw('record-dispatch', known)).reply.error.code, 'CONFLICT');
  await observe(f, 'worker');
  await observe(f, 'other');
  await f.grant('other', 'one');
  const early = await f.claim('other', 'one', 'early');
  assert.equal(early.code, 3);
  assert.equal(early.reply.error.code, 'RECOVERY_REQUIRED');
  assert.equal((await f.ok('show', { taskId: 'one' })).result.assignment, null);
  await f.ok('record-dispatch', known);
  const wrong = await f.claim('other', 'one', 'wrong');
  assert.equal(wrong.code, 3);
  assert.equal(wrong.reply.error.code, 'RECOVERY_REQUIRED');
  assert.equal((await f.ok('show', { taskId: 'one' })).result.assignment, null);
  assert.equal((await f.claim('worker', 'one', 'ungranted')).code, 2);
  await f.grant('worker', 'one');
  assert.equal((await f.claim('worker', 'one', 'confirmed')).code, 0);
  const result = await f.ok('schedule', { slots: [{ role, workerId: 'worker' }] });
  assert.deepEqual(result.result.selected, []);
  assert.deepEqual(result.result.pending, []);
  assertRedacted(result, [f.leadToken, ...Object.values(f.workers)]);
});

// Concurrent callers may see the same preview. Exactly one durable invitation may win the CAS.
test('a racing dispatch cannot create two invitations or authorize a worker', async t => {
  const { f, attempt } = await scenario(t);
  const batch = await Promise.all([1, 2, 3, 4].map(i =>
    f.raw('dispatch-next', { ...attempt, operationId: 'race-' + i, attemptId: 'invite-' + i })));
  assert.equal(batch.filter(row => !row.code).length, 1);
  assert.deepEqual(batch.filter(row => row.code).map(row => row.reply.error.code), Array(3).fill('CONFLICT'));
  assert.equal((await f.ok('schedule', { slots })).result.pending.length, 1);
  assert.deepEqual((await f.ok('inspect')).result.assignments, []);
});

// A normal grant and a second registration must not turn one live host principal into two workers.
test('direct claim and readiness reject a busy principal under another name', async t => {
  const { f } = await scenario(t);
  await observe(f, 'worker');
  await observe(f, 'alias', 'worker');
  await f.grant('worker', 'one');
  await f.grant('alias', 'two');
  await invite(f, 'one', 'worker', role, 'host');
  assert.equal((await f.claim('worker', 'one')).code, 0);
  const before = (await f.ok('inspect')).result;
  const denied = await f.claim('alias', 'two');
  assert.equal(denied.reply.error?.code, 'CONFLICT');
  assert.deepEqual((await f.ok('inspect')).result, before);
  assert.deepEqual((await f.ok('ready', { actorId: 'alias', workerToken: f.workers.alias })).result.tasks, []);
});

// A nominally matching role without the actual execution capability must not bind an invitation.
test('an unusable transport cannot consume a planned seat', async t => {
  const { f, attempt } = await scenario(t);
  await f.ok('dispatch-next', attempt);
  await f.ok('register', { worker: { id: 'reader', hostId: 'host', role, mode: 'direct',
    capabilities: ['read'], workerToken: secret(), principal: { hostId: 'host', agentId: 'agent', evidenceRefs } } });
  const known = { role, taskId: 'one', attemptId: 'first', status: 'known', hostId: 'host',
    workerId: 'reader', capacityObservation: available, evidenceRefs };
  assert.notEqual((await f.raw('record-dispatch', known)).code, 0);
  assert.equal((await f.ok('schedule')).result.pending[0].status, 'planned');
});

// A transfer honors the recipient's other live work even when an explicit grant already exists.
test('a busy host cannot be assigned a second task by a transfer under an alias', async t => {
  const { f } = await scenario(t);
  await observe(f, 'acting');
  await observe(f, 'original');
  await observe(f, 'alias', 'acting');
  await f.grant('acting', 'one');
  await f.grant('original', 'two');
  await f.grant('alias', 'two');
  await invite(f, 'one', 'acting', role, 'host');
  assert.equal((await f.claim('acting', 'one')).code, 0);
  await invite(f, 'two', 'original', role, 'host');
  assert.equal((await f.claim('original', 'two')).code, 0);
  const before = (await f.ok('inspect')).result;
  const blocked = await f.raw('transfer', { taskId: 'two', taskRevision: 3, newWorkerId: 'alias',
    newClaimToken: secret(), reason: 'Handoff', handoffRefs: evidenceRefs, expectedApprovalRevision: 2,
    writesStopped: true, processStopped: true });
  assert.equal(blocked.reply.error?.code, 'CONFLICT');
  assert.deepEqual((await f.ok('inspect')).result, before);
});

// Manual allocation cannot invalidate a managed invitation between the host launch and the claim.
test('a coordinated checkout hold protects the real claim path and releases on confirmed failure', async t => {
  const f = await fixture(t);
  await f.task('a');
  await f.task('b');
  await f.worker('second');
  await f.grant('second', 'b');
  const slots = [{ role: 'backend' }];
  const preview = (await f.ok('schedule', { slots })).result;
  const observation = { attemptId: 'reserved', taskId: 'a', role: 'backend', evidenceRefs };
  await f.ok('dispatch-next', { ...observation, slots, slot: 0, expectedRevision: preview.revision });
  assert.equal((await f.claim('second', 'b', 'before')).reply.error?.code, 'SCOPE_CONFLICT');
  assert.deepEqual((await f.ok('ready')).result.tasks, []);
  await f.ok('record-dispatch', { ...observation, status: 'failed',
    capacityObservation: { available: false, evidenceRefs } });
  assert.equal((await f.claim('second', 'b', 'after')).code, 0);
});

// The checkout reservation belongs to the actual assignment until explicitly released.
test('a managed write stays protected across transfer, amendment and cancel until release', async t => {
  const f = await fixture(t);
  for (const id of ['a', 'b']) await f.task(id);
  await observe(f, 'original', 'original', 'backend');
  await observe(f, 'replacement', 'replacement', 'backend');
  await f.worker('other');
  await f.grant('original', 'a');
  await f.grant('replacement', 'a');
  await f.grant('other', 'b');
  const slots = [{ role: 'backend' }];
  const invite = { attemptId: 'start', role: 'backend', taskId: 'a', evidenceRefs };
  const selected = (await f.ok('schedule', { slots })).result;
  await f.ok('dispatch-next', { ...invite, slots, slot: 0, expectedRevision: selected.revision });
  const read = async () => (await f.ok('show', { taskId: 'a' })).result.task;
  const change = async () => {
    const task = await read();
    return { taskId: 'a', taskRevision: task.taskRevision, expectedInputRevision: task.inputRevision,
      patch: { scope: { read: [], write: [] } }, reason: 'Delegate remaining checks' };
  };
  const pending = await f.raw('amend', await change());
  assert.equal(pending.reply.error?.code, 'RECOVERY_REQUIRED');
  await f.ok('record-dispatch', { ...invite, status: 'known', hostId: 'host',
    workerId: 'original', capacityObservation: available });
  assert.equal((await f.claim('original', 'a')).code, 0);
  const denied = async step => {
    assert.equal((await f.claim('other', 'b', step)).reply.error?.code, 'SCOPE_CONFLICT', step);
    assert.deepEqual((await f.ok('schedule', { slots, taskIds: ['b'] })).result.selected, [], step);
  };
  await denied('initial');
  await f.ok('transfer', { taskId: 'a', taskRevision: 3, newWorkerId: 'replacement',
    newClaimToken: secret(), reason: 'Handoff', handoffRefs: evidenceRefs, expectedApprovalRevision: 2,
    writesStopped: true, processStopped: true });
  await denied('transferred');
  await f.ok('amend', await change());
  await denied('amended');
  await f.ok('cancel', { taskId: 'a', taskRevision: (await read()).taskRevision,
    reason: 'Work stopped', evidenceRefs });
  await denied('canceled');
  // A canceled writer with an outstanding hold is not available for an unrelated read either.
  await f.ok('sync-task', { action: 'prepare', contractApproved: true, task: {
    id: 'read', title: 'Read', outcome: 'Report', scope: { read: [], write: [] },
    eligibleRoles: ['backend'], sourceRefs: evidenceRefs, acceptanceRefs: evidenceRefs,
  } });
  const reuse = async () => (await f.ok('schedule', { taskIds: ['read'],
    slots: [{ role: 'backend', workerId: 'replacement' }] })).result.selected;
  assert.deepEqual(await reuse(), []);
  await f.ok('release', { taskId: 'a', taskRevision: (await read()).taskRevision,
    writesStopped: true, processStopped: true });
  assert.equal((await reuse()).length, 1);
  assert.equal((await f.claim('other', 'b', 'released')).code, 0);
});

// A stopped author may move on. A defect cannot silently put that same executor back on two tasks.
test('return preserves the freeze when the original executor has moved on to other work', async t => {
  const { f } = await scenario(t);
  await observe(f, 'author');
  for (const id of ['one', 'two']) await f.grant('author', id);
  await invite(f, 'one', 'author', role, 'host');
  const owner = { actorId: 'author', workerToken: f.workers.author, taskId: 'one', claimToken: secret() };
  const assignment = (await f.ok('claim', { ...owner, taskRevision: 2 })).result.assignment;
  await f.ok('submit', { ...owner, assignmentId: assignment.id, taskRevision: 3,
    inputRevision: 'original', writesStopped: true, processStopped: true, evidenceRefs });
  await invite(f, 'two', 'author', role, 'host');
  assert.equal((await f.claim('author', 'two')).code, 0);
  const snapshot = (await f.ok('inspect')).result;
  const returned = await f.raw('return', { taskId: 'one', taskRevision: 4, reason: 'New defect found' });
  assert.equal(returned.reply.error?.code, 'CONFLICT');
  assert.deepEqual((await f.ok('inspect')).result, snapshot);
});
