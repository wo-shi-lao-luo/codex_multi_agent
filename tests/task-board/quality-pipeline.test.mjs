/** CLI regressions for development, integration and retesting against a real isolated Board. */
import { mkdir } from 'node:fs/promises';
import { join } from 'node:path';
import test from 'node:test';
import assert from 'node:assert/strict';
import { summarizePhases } from '../../packages/task-board/src/coordination/dispatch-metrics.mjs';
import { fixture, secret } from './helpers.mjs';

const role = 'team-backend-engineer';
const slots = [{ role }, { role }];
const evidenceRefs = ['fixture/api', 'fixture/render'];
const policy = { requiredChecks: [], developerChecks: ['backend', 'frontend'] };

function contract(id, fields = {}) {
  return { id, title: id, outcome: 'Usable slice', eligibleRoles: [role],
    sourceRefs: ['fixture/spec'], acceptanceRefs: ['fixture/checks'],
    scope: { read: [], write: ['src/' + id + '.mjs'] }, ...fields };
}

async function prepare(f, task) {
  await f.ok('sync-task', { action: 'prepare', contractApproved: true, task });
}

// Both boundaries must carry passing evidence on the exact submission, even for a direct writer.
test('a full-stack handoff rejects absent, stale, failed or incomplete checks without freezing', async t => {
  const f = await fixture(t);
  const taskId = 'slice';
  const role = 'team-fullstack-engineer';
  await f.worker('dev', role);
  const task = contract(taskId, { eligibleRoles: [role] });
  assert.equal((await f.raw('add', { task })).reply.error.code, 'INVALID_INPUT');
  await f.ok('add', { task: { ...task, acceptancePolicy: policy } });
  await f.ok('approve', { taskId, taskRevision: 1 });
  await f.grant('dev', taskId);
  const identity = { actorId: 'dev', workerToken: f.workers.dev, claimToken: secret(), taskId };
  const claim = await f.ok('claim', { ...identity, taskRevision: 2 });
  const submission = { ...identity, taskRevision: claim.result.task.taskRevision,
    assignmentId: claim.result.assignment.id, inputRevision: 'slice-v1', evidenceRefs,
    writesStopped: true, processStopped: true };
  const checks = policy.developerChecks.map((boundary, i) => ({
    boundary, inputRevision: 'slice-v1', outcome: 'passed', evidenceRef: evidenceRefs[i],
  }));
  for (const selfTests of [undefined, [], [checks[0]], [checks[0], checks[0]],
    [checks[0], { ...checks[1], outcome: 'blocked' }],
    [checks[0], { ...checks[1], inputRevision: 'old' }],
    [checks[0], { ...checks[1], evidenceRef: 'missing' }]]) {
    const denied = await f.raw('submit', { ...submission, selfTests });
    assert.equal(denied.reply.error?.code, 'INVALID_INPUT');
  }
  await f.ok('submit', { ...submission, selfTests: checks });
  const { submissions } = (await f.ok('show', { taskId })).result;
  assert.deepEqual(submissions.map(row => row.selfTests), [checks]);
});

// Same-checkout concurrency requires explicit mutual consent and distinct physical resources.
test('shared checkout selection respects one-sided opt-in, reads and resource locks', async t => {
  const f = await fixture(t);
  const resources = [{ kind: 'resource', key: 'build', mode: 'exclusive' }];
  const safe = { sharedCheckoutWrites: true };
  await prepare(f, contract('a', { ...safe, resources }));
  await prepare(f, contract('b', safe));
  await prepare(f, contract('c'));
  await prepare(f, contract('d', { ...safe, resources }));
  await prepare(f, contract('e', { ...safe, scope: { write: ['other'], read: ['src/a.mjs'] } }));
  for (const id of ['b', 'c', 'd', 'e']) {
    const plan = (await f.ok('dispatch-plan', { slots, taskIds: ['a', id] })).result;
    assert.equal(plan.selected.length, id === 'b' ? 2 : 1, id);
  }
});

// A long test tail can dominate a small edit. Respect higher explicit priority regardless of estimate.
test('rank equivalent ready tasks by total expected minutes including verification', async t => {
  const f = await fixture(t);
  const estimate = independentTest => ({ implementation: 4, selfTest: 1, integration: 2, independentTest });
  await prepare(f, contract('a', { estimateMinutes: estimate(1) }));
  await prepare(f, contract('b', { estimateMinutes: estimate(50) }));
  await prepare(f, contract('c', { priority: 1 }));
  const plan = async taskIds => (await f.ok('schedule', { slots, taskIds })).result.selected[0];
  assert.equal((await plan(['a', 'b', 'c'])).id, 'c');
  const longest = await plan(['a', 'b']);
  assert.equal(longest.id, 'b');
  assert.equal(longest.estimatedMinutes, 57);
});

const stopped = { writesStopped: true, processStopped: true };
const capacityObservation = { available: true, evidenceRefs };
const hostId = 'local';

// Exercise both preparations and actual claims, including the invitation window.
async function start(f, taskId, role, mode, workerId = taskId) {
  const slots = [{ role }];
  const plan = (await f.ok('schedule', { slots, taskIds: [taskId] })).result;
  const selected = plan.selected[0];
  assert.ok(selected, JSON.stringify(plan.blocked));
  const request = { taskId, role, attemptId: 'start-' + taskId, evidenceRefs };
  await f.ok('dispatch-next', { ...request, slots, slot: 0,
    taskIds: [taskId], expectedRevision: plan.revision });
  const worker = { id: workerId, hostId, role, mode, workerToken: secret(),
    capabilities: [mode === 'lead-proxy' ? 'read' : 'write'],
    principal: { hostId, agentId: workerId, evidenceRefs } };
  const claimToken = secret();
  const bound = (await f.ok('dispatch-bind', { ...request, hostId, capacityObservation,
    workerId, status: 'known', worker, claimToken, approvalRevision: selected.approvalRevision,
    taskRevision: selected.taskRevision })).result;
  return { taskId, claimToken, assignmentId: bound.assignment.id,
    taskRevision: bound.task.taskRevision, reportedByWorkerId: workerId };
}

// After allocation, permission applies only to the approved writer pair. A third owner stays blocked.
test('held shared claims permit a second disjoint writer but never a nonconsenting peer', async t => {
  const f = await fixture(t);
  const sharedCheckoutWrites = true;
  for (const id of ['one', 'two']) await prepare(f, contract(id, { sharedCheckoutWrites }));
  await prepare(f, contract('three'));
  const first = await start(f, 'one', role, 'lead-recorded');
  await start(f, 'two', role, 'lead-recorded');
  const plan = (await f.ok('schedule', { taskIds: ['three'], slots })).result;
  assert.equal(plan.selected.length, 0);
  assert.equal(plan.blocked[0].reason, 'SCOPE_CONFLICT');
  assert.equal((await f.ok('show', { taskId: 'one' })).result.assignment.id, first.assignmentId);
});

// A repaired freeze can use the original independent tester, never their previous verdict or grant.
test('short recheck binds a fresh freeze, rolls back invalid finishes and leaves acceptance separate', async t => {
  const f = await fixture(t);
  const writer = 'dev';
  await prepare(f, contract(writer));
  const owner = await start(f, writer, role, 'lead-recorded');
  const missing = await f.raw('lead-record-report', { ...owner, ...stopped, action: 'submit',
    inputRevision: 'v1', evidenceRefs, reportEvidenceRefs: evidenceRefs });
  assert.equal(missing.reply.error?.code, 'INVALID_INPUT');
  async function freeze(inputRevision) {
    const taskRevision = (await f.ok('show', { taskId: writer })).result.task.taskRevision;
    return (await f.ok('lead-record-report', { ...owner, taskRevision, action: 'submit',
      ...stopped, reportEvidenceRefs: evidenceRefs, evidenceRefs, inputRevision,
      selfTests: [{ boundary: 'backend', outcome: 'passed', evidenceRef: evidenceRefs[0], inputRevision }] })).result.task;
  }
  const original = await freeze('v1');
  const tester = 'team-tester';
  const verify = id => prepare(f, contract(id, { scope: { read: [], write: [] }, eligibleRoles: [tester],
    verification: { kind: 'independent-test', subjectTaskId: writer },
    dependencies: [{ taskId: writer, gate: 'frozen-submission' }] }));
  await verify('first');
  const prior = await start(f, 'first', tester, 'lead-proxy');
  const old = await f.ok('lead-proxy-report', { ...prior, action: 'submit', ...stopped,
    evidenceRefs, inputRevision: 'check-v1' });
  await f.ok('release', { taskId: 'first', taskRevision: old.result.task.taskRevision, ...stopped });
  await f.ok('return', { taskId: writer, taskRevision: original.taskRevision, reason: 'repair' });
  const patched = await freeze('v2');
  await verify('second');
  const common = { taskId: 'second', role: tester, workerId: 'first', hostId,
    claimToken: secret(), subjectFreezeRevision: patched.freezeRevision, evidenceRefs };
  const plan = (await f.ok('dispatch-plan', { slots: [{ role: tester, workerId: 'first' }] })).result;
  const begin = { ...common, previousTaskId: 'first', expectedRevision: plan.revision,
    capacityObservation, attemptId: 'reuse', taskRevision: 2, approvalRevision: 2 };
  for (const invalid of [{ subjectFreezeRevision: original.freezeRevision },
    { workerId: 'dev' }, { capacityObservation: { available: false, evidenceRefs } }]) {
    assert.notEqual((await f.raw('recheck-start', { ...begin, ...invalid })).code, 0);
  }
  const active = (await f.ok('recheck-start', begin)).result;
  assert.notEqual(active.assignment.id, prior.assignmentId);
  const finish = { ...common, ...stopped, inputRevision: 'check-v2',
    assignmentId: active.assignment.id, taskRevision: active.task.taskRevision };
  assert.notEqual((await f.raw('recheck-finish', { ...finish, processStopped: false })).code, 0);
  const result = (await f.ok('recheck-finish', finish)).result;
  assert.equal(result.task.state, 'submitted');
  assert.equal(result.task.cleanupPending, false);
  const current = (await f.ok('show', { taskId: 'second' })).result;
  assert.equal(current.assignment, null);
  assert.equal(current.submissions[0].inputBindings[0].gateRevision, patched.freezeRevision);
});

// Optional planning fields fail closed before recording invalid shared ownership or false estimates.
test('reject malformed delivery metadata and unsafe sharing without creating a task', async t => {
  const f = await fixture(t);
  for (const fields of [
    { sharedCheckoutWrites: 'true' },
    { sharedCheckoutWrites: true, scope: { read: [], write: ['_work'] } },
    { sharedCheckoutWrites: true, scope: { read: [], write: ['src'] } },
    { sharedCheckoutWrites: true, scope: { read: [], write: ['.git/config'] } },
    { estimateMinutes: { implementation: 5 } },
    { estimateMinutes: { implementation: 5, selfTest: 0, integration: 2, independentTest: -1 } },
    { acceptancePolicy: { requiredChecks: [], developerChecks: ['frontend', 'frontend'] } },
  ]) {
    assert.notEqual((await f.raw('add', { task: contract('invalid', fields) })).code, 0);
  }
  assert.equal((await f.ok('status')).result.scheduling.totalTasks, 0);
});

// Developer test time, independent testing and waits stay separate. Never infer the final interval.
test('observed delivery phases separate testing from time awaiting resources or a person', () => {
  const labels = ['self-test', 'waiting-tool', 'user-trial', 'impact-test', 'waiting-human', 'handoff'];
  const events = labels.map((phase, i) => ({ type: 'dispatch-phase', at: new Date(i * 1000).toISOString(),
    data: { phase, revision: i + 1, taskId: 'sample', assignmentId: 'assigned' } }));
  const { phaseMs, modelUsage } = summarizePhases(events);
  assert.deepEqual(phaseMs, Object.fromEntries(labels.slice(0, -1).map(key => [key, 1000])));
  assert.equal(modelUsage, null);
});

// A missing leaf can become a directory between planning and assignment. Recheck before granting.
test('an approved shared file that becomes a directory cannot be dispatched', async t => {
  const f = await fixture(t);
  await prepare(f, contract('leaf', { sharedCheckoutWrites: true }));
  const before = (await f.ok('schedule', { slots })).result;
  assert.equal(before.selected.length, 1);
  await mkdir(join(f.project, 'src', 'leaf.mjs'));
  const after = (await f.ok('schedule', { slots })).result;
  assert.equal(after.selected.length, 0);
  assert.equal(after.blocked[0].reason, 'INVALID_INPUT');
});

// Only fresh production writers acquire defaults. Explicit internal checks and readers stay scoped.
test('role defaults distinguish API, UI, agent, data and read-only contracts', async t => {
  const f = await fixture(t);
  for (const [id, role, boundary] of [
    ['api', 'team-backend-engineer', 'backend'], ['ui', 'team-frontend-engineer', 'frontend'],
    ['agent', 'team-ai-engineer', 'ai'], ['data', 'team-database-specialist', 'logic'],
  ]) {
    await prepare(f, contract(id, { eligibleRoles: [role] }));
    const { task } = (await f.ok('show', { taskId: id })).result;
    assert.deepEqual(task.acceptancePolicy.developerChecks, [boundary]);
  }
  await prepare(f, contract('reader', { scope: { read: ['src'], write: [] } }));
  const reader = (await f.ok('show', { taskId: 'reader' })).result.task;
  assert.equal(reader.acceptancePolicy.developerChecks, undefined);
  await prepare(f, contract('internal', { acceptancePolicy: { requiredChecks: [], developerChecks: ['logic'] } }));
  const internal = (await f.ok('show', { taskId: 'internal' })).result.task;
  assert.deepEqual(internal.acceptancePolicy.developerChecks, ['logic']);
});

// Changing the production role must not silently reuse a prior boundary or erase independent gates.
test('role amendment reaffirms developer boundaries and preserves the review gate', async t => {
  const f = await fixture(t);
  const taskId = 'move';
  const requiredChecks = [{ id: 'review', kind: 'independent-review' }];
  await prepare(f, contract(taskId, { acceptancePolicy: { requiredChecks } }));
  const request = { taskId, expectedInputRevision: 1, taskRevision: 2, reason: 'new owner',
    patch: { eligibleRoles: ['team-frontend-engineer'], scope: { read: [], write: ['form.tsx'] } } };
  const rejected = await f.raw('amend', request);
  assert.equal(rejected.reply.error?.code, 'INVALID_INPUT');
  const before = (await f.ok('show', { taskId })).result.task;
  assert.deepEqual(before.acceptancePolicy, { requiredChecks, developerChecks: ['backend'] });
  const amended = await f.ok('amend', { ...request, patch: { ...request.patch,
    acceptancePolicy: { requiredChecks, developerChecks: ['frontend'] } } });
  assert.deepEqual(amended.result.task.acceptancePolicy, { requiredChecks, developerChecks: ['frontend'] });
});
