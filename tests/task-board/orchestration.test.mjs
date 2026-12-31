/** Verify the Lead's orchestration loop at the real JSON + SQLite boundary. */
import assert from 'node:assert/strict';
import test from 'node:test';
import { fixture, invite, assertRedacted, secret } from './helpers.mjs';

const role = 'team-tester';
const slots = [{ role }, { role }];
const exclusive = key => ({ kind: 'resource', key, mode: 'exclusive' });

// Prepare a bounded work package without registering, authorizing or claiming a worker.
async function prepare(f, id, overrides = {}) {
  await f.ok('sync-task', { action: 'prepare', contractApproved: true, task: {
    id, title: id, outcome: 'Reach a distinct observable result',
    eligibleRoles: [role], sourceRefs: ['docs/spec.md'], acceptanceRefs: ['tests/check.md'],
    scope: { read: [], write: [] }, ...overrides,
  } });
}

async function register(f, id, principal = id, workerRole = role) {
  const workerToken = secret();
  await f.ok('register', { worker: {
    id, hostId: 'fixture', role: workerRole, mode: 'direct', capabilities: ['read', 'write'],
    workerToken, principal: { hostId: 'fixture', agentId: principal, evidenceRefs: ['host/observed'] },
  } });
  f.workers[id] = workerToken;
}

// O2: a cold queue must explain viable tasks before registration without mutating or granting.
test('schedule distinguishes unseen capacity, no capacity and a new role from a grant', async t => {
  const f = await fixture(t);
  await prepare(f, 'a');
  const before = (await f.ok('inspect')).result;
  const cold = (await f.ok('schedule')).result;
  assert.equal(cold.availableSlots, null);
  assert.equal(cold.candidateCount, 1);
  assert.deepEqual(cold.selected, []);
  assert.equal(cold.deferred[0].reason, 'capacity-unknown');
  const full = (await f.ok('schedule', { slots: [] })).result;
  assert.equal(full.availableSlots, 0);
  assert.equal(full.deferred[0].reason, 'capacity');
  const plan = (await f.ok('schedule', { slots })).result;
  assert.equal(plan.selected[0].id, 'a');
  assert.equal(plan.selected[0].action, 'spawn');
  assert.equal(plan.selected[0].role, role);
  assert.equal(plan.selected[0].taskRevision, 2);
  assert.deepEqual((await f.ok('inspect')).result, before);
  assert.deepEqual((await f.ok('ready')).result.tasks, []);
  await register(f, 'one');
  const reuse = [{ role, workerId: 'one' }];
  assert.equal((await f.ok('schedule', { slots: reuse })).result.selected[0].action, 'grant');
  assert.equal((await f.claim('one', 'a')).reply.error.code, 'UNAUTHORIZED');
  await f.grant('one', 'a');
  const authorized = (await f.ok('schedule', { slots: reuse })).result;
  assert.equal(authorized.selected[0].action, 'assign');
  assertRedacted(authorized, [f.leadToken, f.workers.one]);
  await invite(f, 'a', 'one', role, 'fixture');
  assert.equal((await f.claim('one', 'a')).code, 0);
  assert.equal((await f.ok('schedule', { slots })).result.candidateCount, 0);
});

// O1: accept two real seats of one role, rank before trimming, and honor *all* shared resources.
test('batching protects later paths and logical resources, prioritizing useful independent work', async t => {
  const f = await fixture(t);
  await prepare(f, 'a-conflict', { resources: [exclusive('port'), exclusive('builder')] });
  await prepare(f, 'b-wait', { dependencies: [{ taskId: 'a-conflict', gate: 'accepted-result' }] });
  await prepare(f, 'y-independent');
  await prepare(f, 'z-hotfix', { priority: 1, resources: [exclusive('builder')] });
  const plan = (await f.ok('schedule', { slots, limit: 1 })).result;
  assert.deepEqual(plan.selected.map(item => item.id), ['z-hotfix', 'y-independent']);
  assert.equal(plan.deferred[0].reason, 'batch-conflict');
  assert.equal(plan.candidateCount, 3);
  assert.equal(plan.blocked[0].id, 'b-wait');
  assert.equal(plan.blocked[0].reason, 'DEPENDENCY_BLOCKED');
  const restricted = (await f.ok('schedule', { slots, taskIds: ['a-conflict', 'y-independent'] })).result;
  assert.deepEqual(restricted.selected.map(item => item.id), ['a-conflict', 'y-independent']);
  await register(f, 'hotfix');
  await f.grant('hotfix', 'z-hotfix');
  await invite(f, 'z-hotfix', 'hotfix', role, 'fixture');
  assert.equal((await f.claim('hotfix', 'z-hotfix')).code, 0);
  const held = (await f.ok('schedule', { slots })).result;
  assert.equal(held.blocked.find(item => item.id === 'a-conflict').reason, 'SCOPE_CONFLICT');
  assert.deepEqual(held.selected.map(item => item.id), ['y-independent']);
});

// O2: neither a duplicated identity nor an unknown dispatch creates another real execution seat.
test('Lead-only queries reject false capacity and preserve uncertain dispatch outcomes', async t => {
  const f = await fixture(t);
  await register(f, 'one', 'real');
  await register(f, 'alias', 'real');
  await prepare(f, 'probe');
  const identity = { actorId: 'one', workerToken: f.workers.one, leadToken: undefined };
  assert.equal((await f.raw('schedule', identity)).reply.error.code, 'UNAUTHORIZED');
  assert.equal((await f.raw('workspace-preflight', identity)).reply.error.code, 'UNAUTHORIZED');
  const aliases = ['one', 'alias'].map(workerId => ({ role, workerId }));
  for (const bad of [aliases, Array(7).fill({ role }), [{ role: 'wrong', workerId: 'one' }], null]) {
    assert.equal((await f.raw('schedule', { slots: bad })).reply.error.code, 'INVALID_INPUT');
  }
  const version = (await f.ok('schedule')).result.revision;
  const attempt = { role, attemptId: 'unclear', status: 'unknown', taskId: 'probe',
    capacityObservation: { available: null, evidenceRefs: ['host/no-reply'] },
    evidenceRefs: ['host/no-reply'] };
  await f.ok('record-dispatch', attempt);
  assert.equal((await f.raw('schedule', { slots, expectedRevision: version })).reply.error.code, 'CONFLICT');
  const uncertain = (await f.ok('schedule', { slots })).result;
  assert.deepEqual(uncertain.selected, []);
  assert.equal(uncertain.deferred[0].reason, 'dispatch-unresolved');
  await f.ok('record-dispatch', { ...attempt, status: 'failed' });
  assert.equal((await f.ok('schedule', { slots })).result.selected.length, 1);
});

// Use real grants and closed submissions so the stage transition depends on both results.
async function finishCheck(f, id) {
  await register(f, id);
  await invite(f, id, id, role, 'fixture');
  await f.grant(id, id);
  const owner = { actorId: id, workerToken: f.workers[id], taskId: id, claimToken: secret() };
  const { assignment } = (await f.ok('claim', { ...owner, taskRevision: 2 })).result;
  const evidenceRefs = ['fixture/' + id];
  await f.ok('submit', { ...owner, taskRevision: 3, assignmentId: assignment.id,
    writesStopped: true, processStopped: true, inputRevision: 'case-v1', evidenceRefs });
  await f.ok('accept', { taskId: id, taskRevision: 4, gatesSatisfied: true, evidenceRefs });
  const { task } = (await f.ok('show', { taskId: id })).result;
  return { checkId: id, taskId: id, submissionId: task.acceptedResult.submissionId };
}

// O4: verification consumes a specific freeze, production waits for acceptance, unrelated work proceeds.
test('freeze permits independent testers with the next stage, never the author as a checker', async t => {
  const f = await fixture(t);
  await register(f, 'author');
  await register(f, 'alias', 'author');
  const checks = ['browser', 'data'].map(id => ({ id, kind: 'independent-test' }));
  await prepare(f, 'draft', { acceptancePolicy: { requiredChecks: checks } });
  await f.grant('author', 'draft');
  for (const id of ['browser', 'data']) {
    await prepare(f, id, { dependencies: [{ taskId: 'draft', gate: 'frozen-submission' }],
      verification: { kind: 'independent-test', subjectTaskId: 'draft' } });
  }
  await prepare(f, 'consumer', { dependencies: [{ taskId: 'draft', gate: 'accepted-result' }] });
  await prepare(f, 'next', { eligibleRoles: ['team-backend-engineer'] });
  const seats = [...slots, { role: 'team-backend-engineer' }];
  const first = (await f.ok('schedule', { slots: seats })).result;
  assert.deepEqual(first.selected.map(item => item.id), ['draft', 'next']);
  await invite(f, 'draft', 'author', role, 'fixture');
  const claimToken = secret();
  const assignment = (await f.ok('claim', { actorId: 'author', workerToken: f.workers.author,
    taskId: 'draft', taskRevision: 2, claimToken })).result.assignment;
  await f.ok('submit', { actorId: 'author', workerToken: f.workers.author, taskId: 'draft',
    taskRevision: 3, assignmentId: assignment.id, claimToken, writesStopped: true,
    processStopped: true, inputRevision: 'case-v1', evidenceRefs: ['fixture/freeze'] });
  const frozen = (await f.ok('schedule', { slots: seats })).result;
  assert.deepEqual(frozen.selected.map(item => item.id), ['browser', 'data', 'next']);
  assert.equal(frozen.blocked[0].id, 'consumer');
  const reuse = await f.ok('schedule', { slots: [{ role, workerId: 'alias' }] });
  assert.deepEqual(reuse.result.selected, []);
  const accept = { taskId: 'draft', taskRevision: 4, evidenceRefs: ['fixture/passed'], gatesSatisfied: true };
  const browser = await finishCheck(f, 'browser');
  const incomplete = await f.raw('accept', { ...accept, checkResults: [browser] });
  assert.equal(incomplete.reply.error?.code, 'DEPENDENCY_BLOCKED');
  const data = await finishCheck(f, 'data');
  await f.ok('accept', { ...accept, checkResults: [browser, data] });
  const selectable = async () => (await f.ok('schedule', { slots, taskIds: ['consumer'] })).result.selected;
  assert.equal((await selectable()).length, 1);
  const { task } = (await f.ok('show', { taskId: 'data' })).result;
  await f.ok('reopen', { taskId: 'data', taskRevision: task.taskRevision, reason: 'Invalid test fixture' });
  assert.deepEqual(await selectable(), []);
  assert.equal((await f.ok('schedule', { slots: seats, taskIds: ['next'] })).result.selected.length, 1);
});
