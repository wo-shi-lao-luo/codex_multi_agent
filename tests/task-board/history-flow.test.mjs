/** Exercise derived verification history through the Board CLI and isolated SQLite storage. */
import assert from 'node:assert/strict';
import test from 'node:test';
import { fixture, secret } from './helpers.mjs';

const goalId = 'delivery';
const role = 'team-tester';
const subjectId = 'feature';
const evidenceRefs = ['test-run/results'];
const slots = [{ role }];

function packageFor(id, kind, task = {}) {
  return {
    kind, interruptible: true,
    task: {
      id, title: id, outcome: 'Complete delivery', sourceRefs: ['source/work'],
      acceptanceRefs: ['acceptance/delivery'], eligibleRoles: [role],
      scope: { read: [], write: [] }, ...task,
    },
  };
}

function checkPackage(id, acceptanceRefs = ['acceptance/delivery']) {
  return packageFor(id, 'verification', {
    outcome: 'Verify delivery and re-open it from the customer entry', acceptanceRefs,
    verification: { kind: 'independent-test', subjectTaskId: subjectId },
    dependencies: [{ taskId: subjectId, gate: 'frozen-submission' }],
  });
}

async function status(f) {
  return (await f.ok('orchestrate-status', { goalId, slots })).result;
}

async function prepare(f, packages) {
  return f.ok('orchestrate-start', { goalId, packages, contractApproved: true, slots });
}

async function next(f, options = {}) {
  const { revision } = await status(f);
  return (await f.ok('orchestrate-next', {
    goalId, expectedRevision: revision, slots, evidenceRefs, ...options,
  })).result;
}

async function show(f, taskId) {
  return (await f.ok('show', { taskId })).result.task;
}

async function submitSubject(f, inputRevision) {
  const claimToken = secret();
  const { local } = await next(f, { leadAvailable: true, leadClaimToken: claimToken });
  assert.equal(local.taskId, subjectId);
  await f.ok('orchestrate-result', {
    goalId, release: true,
    report: {
      ...local, workerId: 'lead', claimToken, action: 'submit', inputRevision, evidenceRefs,
      writesStopped: true, processStopped: true,
    },
  });
}

// Consume the actual subject freeze via a distinct registered checker and a real release.
async function finishCheck(f, taskId, { release = true } = {}) {
  const { actions } = await next(f);
  const action = actions[0];
  assert.equal(action.taskId, taskId);
  const workerId = `${taskId}-checker`;
  const hostId = 'fixture';
  const claimToken = secret();
  const { result: bound } = await f.ok('orchestrate-bind', {
    ...action, goalId, workerId, role, hostId, status: 'known', claimToken, evidenceRefs,
    capacityObservation: { available: true, evidenceRefs },
    worker: {
      id: workerId, hostId, role, mode: 'lead-proxy', capabilities: ['read'],
      workerToken: secret(), principal: { hostId, agentId: workerId, evidenceRefs },
    },
  });
  const { result: submitted } = await f.ok('orchestrate-result', {
    goalId, release,
    report: {
      taskId, assignmentId: bound.assignment.id, taskRevision: bound.task.taskRevision,
      workerId, claimToken, action: 'submit', inputRevision: `${taskId}-input`, evidenceRefs,
      writesStopped: true, processStopped: true,
    },
  });
  await f.ok('accept', {
    taskId, taskRevision: submitted.receipt.taskRevision, gatesSatisfied: true, evidenceRefs,
  });
  const { acceptedResult } = await show(f, taskId);
  return { checkId: 'workflow', taskId, submissionId: acceptedResult.submissionId };
}

async function acceptSubject(f, checkResult) {
  const task = await show(f, subjectId);
  await f.ok('accept', {
    taskId: subjectId, taskRevision: task.taskRevision, gatesSatisfied: true, evidenceRefs,
    checkResults: [checkResult],
  });
}

async function oldDelivery(f, packages = []) {
  await f.ok('register', { worker: { id: 'lead', role: 'lead', mode: 'lead-inline',
    capabilities: ['read', 'write'], principal: { hostId: 'fixture', agentId: 'lead', evidenceRefs },
  } });
  await prepare(f, [packageFor(subjectId, 'integration', {
    eligibleRoles: ['lead'], allowLeadInline: true,
    acceptancePolicy: { requiredChecks: [{ id: 'workflow', kind: 'independent-test' }] },
  }), checkPackage('check-v1'), ...packages]);
  await submitSubject(f, 'artifact-v1');
  const initial = await finishCheck(f, 'check-v1');
  await acceptSubject(f, initial);
  return initial;
}

async function freezeReplacement(f, packages = [checkPackage('check-v2')]) {
  const task = await show(f, subjectId);
  await f.ok('reopen', { taskId: subjectId, taskRevision: task.taskRevision,
    reason: 'Publish revised work' });
  await prepare(f, packages);
  await submitSubject(f, 'artifact-v2');
  return { previous: task.freezeRevision, current: (await show(f, subjectId)).freezeRevision };
}

test('goal status reclassifies a stale check only after acceptance on a newer freeze', async t => {
  const f = await fixture(t);
  const old = await oldDelivery(f);
  assert.equal((await status(f)).closed, true);

  const { previous, current } = await freezeReplacement(f);
  const { result: { task: stale, history: oldHistory } } = await f.ok('show', {
    taskId: old.taskId, history: true,
  });
  assert.equal(stale.resultValid, false);
  assert.equal(stale.acceptedResult.submissionId, old.submissionId);
  assert.ok(oldHistory.items.some(row => row.type === 'accepted-result' &&
    row.data.acceptedResult.submissionId === old.submissionId));

  const newer = await finishCheck(f, 'check-v2');
  const pending = await status(f);
  assert.deepEqual(pending.reconcile, ['check-v1']);
  assert.deepEqual(pending.superseded, []);
  assert.deepEqual(pending.submitted, [subjectId]);
  assert.equal(pending.closed, false);

  await acceptSubject(f, newer);
  const finished = await status(f);
  assert.deepEqual(finished.reconcile, []);
  assert.deepEqual(finished.superseded, [{
    taskId: 'check-v1', replacementTaskId: 'check-v2', subjectTaskId: subjectId,
    checkId: 'workflow', previousFreezeRevision: previous, replacementFreezeRevision: current,
  }]);
  assert.equal(finished.closed, true);
  const { result: { task, history } } = await f.ok('show', { taskId: old.taskId, history: true });
  assert.deepEqual(task, stale);
  assert.deepEqual(history.items, oldHistory.items);

  const replacement = await show(f, newer.taskId);
  await f.ok('reopen', { taskId: newer.taskId, taskRevision: replacement.taskRevision,
    reason: 'Found a gap in current proof' });
  const invalid = await status(f);
  assert.ok(invalid.reconcile.includes(old.taskId));
  assert.deepEqual(invalid.superseded, []);
  assert.equal(invalid.closed, false);
});

test('same-kind acceptance preserves stale checks with distinct obligations', async t => {
  const f = await fixture(t);
  await oldDelivery(f);
  await freezeReplacement(f, [checkPackage('check-v2', ['acceptance/smoke-only'])]);
  const newer = await finishCheck(f, 'check-v2');
  await acceptSubject(f, newer);
  const finished = await status(f);
  assert.deepEqual(finished.reconcile, ['check-v1']);
  assert.deepEqual(finished.superseded, []);
  assert.equal(finished.closed, false);
});

test('accepting a replacement does not hide its retained cleanup', async t => {
  const f = await fixture(t);
  await oldDelivery(f);
  await freezeReplacement(f);
  const newer = await finishCheck(f, 'check-v2', { release: false });
  await acceptSubject(f, newer);
  const held = await status(f);
  assert.deepEqual(held.reconcile, ['check-v1', 'check-v2']);
  assert.deepEqual(held.superseded, []);
  assert.equal(held.closed, false);

  const { taskRevision } = await show(f, newer.taskId);
  await f.ok('release', { taskId: newer.taskId, taskRevision,
    writesStopped: true, processStopped: true });
  const released = await status(f);
  assert.deepEqual(released.reconcile, []);
  assert.deepEqual(released.superseded.map(row => row.taskId), ['check-v1']);
  assert.equal(released.closed, true);
});

test('a downstream gate still waiting for the old card keeps it in current reconcile', async t => {
  const f = await fixture(t);
  await oldDelivery(f, [packageFor('consumer', 'development', {
    dependencies: [{ taskId: 'check-v1', gate: 'accepted-result' }],
  })]);
  await freezeReplacement(f);
  const newer = await finishCheck(f, 'check-v2');
  await acceptSubject(f, newer);
  const finished = await status(f);
  assert.deepEqual(finished.reconcile, ['check-v1']);
  assert.deepEqual(finished.superseded, []);
  assert.equal(finished.closed, false);
  assert.ok(finished.blocked.some(row => row.id === 'consumer' &&
    row.reason === 'DEPENDENCY_BLOCKED'));
});
