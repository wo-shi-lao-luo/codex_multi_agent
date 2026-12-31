/** Coordinate the host handoff using real operation receipts and a disposable SQLite database. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { fixture, secret, assertRedacted } from './helpers.mjs';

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

async function observe(f, id, agentId = id) {
  const workerToken = secret();
  await f.ok('register', { worker: { id, hostId: 'host', role, mode: 'direct',
    capabilities: ['write'], workerToken, principal: { hostId: 'host', agentId, evidenceRefs } } });
  f.workers[id] = workerToken;
}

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
