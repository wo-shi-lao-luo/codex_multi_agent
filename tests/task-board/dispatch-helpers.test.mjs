/** Exercise atomic dispatch handoff and redacted status through the isolated Board CLI. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { dispatchStatus } from '../../packages/task-board/src/coordination/dispatch-helpers.mjs';
import { summarizePhases } from '../../packages/task-board/src/coordination/dispatch-metrics.mjs';
import { assertRedacted, fixture, secret } from './helpers.mjs';

const taskId = 'draft';
const attemptId = 'invitation';
const role = 'team-backend-engineer';
const evidenceRefs = ['fixture/host-observation'];
const workerId = 'observed-worker';
const hostId = 'fixture-native-host';

function actualWorker(mode) {
  return {
    id: workerId, role, mode, hostId, capabilities: ['write'],
    workerToken: secret(), principal: { hostId, agentId: 'native-id', evidenceRefs },
  };
}

async function prepareInvitation(f, reuse = false) {
  await f.ok('sync-task', {
    action: 'prepare', contractApproved: true,
    task: {
      id: taskId, title: 'Draft', outcome: 'Draft reviewed',
      sourceRefs: ['fixture/work'], acceptanceRefs: ['fixture/check'],
      scope: { read: [], write: ['src/draft.mjs'] }, eligibleRoles: [role],
    },
  });
  const slots = [reuse ? { role, workerId } : { role }];
  const { result: plan } = await f.ok('dispatch-plan', { slots });
  const { result: legacyPlan } = await f.ok('schedule', { slots });
  assert.deepEqual(plan, { ...legacyPlan,
    idleCandidates: reuse ? [{ workerId, role, mode: 'lead-recorded' }] : [] });
  assert.equal(plan.selected[0].id, taskId);
  assert.equal(plan.selected[0].action, reuse ? 'grant' : 'spawn');
  await f.ok('dispatch-next', {
    taskId, role, slots, slot: 0, attemptId, expectedRevision: plan.revision, evidenceRefs,
  });
  return {
    operationId: 'bind-receipt', taskId, attemptId, role, workerId, hostId,
    taskRevision: 2, approvalRevision: 2, status: 'known', evidenceRefs,
    capacityObservation: { available: true, evidenceRefs },
  };
}

// A direct binding grants permission without starting the worker or granting a replay after use.
test('a new direct worker gets only a grant and must independently claim it', async t => {
  const f = await fixture(t);
  const worker = actualWorker('direct');
  const request = { ...await prepareInvitation(f), worker };
  // Unknown host results stay pending, and a later known result reconciles that same intent.
  await f.ok('record-dispatch', {
    taskId, attemptId, role, status: 'unknown', evidenceRefs,
    capacityObservation: { available: null, evidenceRefs },
  });

  const before = await f.ok('dispatch-status', { attemptId });
  assert.deepEqual(before.result.anomalies, [{ attemptId, code: 'HOST_OUTCOME_UNKNOWN' }]);
  assert.deepEqual(before.result.metrics.timings, [{ attemptId, inviteToClaimMs: null }]);

  const bound = await f.ok('dispatch-bind', request);
  assert.equal(bound.result.handoff, 'direct-claim');
  assert.equal(bound.result.assignment, null);
  assert.equal(bound.result.attempt.workerId, workerId);
  assert.deepEqual((await f.ok('dispatch-bind', request)).result, bound.result);
  assertRedacted(bound, [f.leadToken, worker.workerToken]);

  const denied = await f.raw('dispatch-status', {
    actorId: workerId, workerToken: worker.workerToken, leadToken: undefined,
  });
  assert.equal(denied.reply.error.code, 'UNAUTHORIZED');
  const pending = await f.ok('dispatch-status', { taskId });
  assert.equal(pending.result.attempts[0].pending, true);
  assert.equal(pending.result.metrics.counts.activeAssignments, 0);
  assert.deepEqual(pending.result.idleCandidates, []);

  f.workers[workerId] = worker.workerToken;
  const claimed = await f.claim(workerId, taskId);
  assert.equal(claimed.code, 0, JSON.stringify(claimed.reply));
  const status = await f.ok('dispatch-status', { attemptId });
  assert.equal(status.result.attempts[0].pending, false);
  assert.equal(status.result.attempts[0].assignmentId, claimed.reply.result.assignment.id);
  assert.equal(status.result.metrics.counts.activeAssignments, 1);
  assert.equal(status.result.metrics.timingSampleCount, 1);
  assert.ok(status.result.metrics.timings[0].inviteToClaimMs >= 0);
  assertRedacted(status, [worker.workerToken]);
  assert.equal((await f.raw('dispatch-bind', request)).reply.error.code, 'STALE_ASSIGNMENT');
});

// A failed claim must leave the invitation reusable and the worker unregistered.
test('bind rolls back registration and host confirmation when the final assignment fails', async t => {
  const f = await fixture(t);
  const worker = actualWorker('lead-recorded');
  const request = await prepareInvitation(f);
  const before = (await f.ok('inspect')).result;
  const failure = await f.raw('dispatch-bind', { ...request, worker });
  assert.equal(failure.reply.error.code, 'INVALID_INPUT');
  assert.deepEqual((await f.ok('inspect')).result, before);
  const stillPlanned = await f.ok('dispatch-status', { attemptId });
  assert.equal(stillPlanned.result.attempts[0].status, 'planned');
  assert.equal(stillPlanned.result.attempts[0].assignmentId, null);

  const claimToken = secret();
  const success = await f.ok('dispatch-bind', { ...request, worker, claimToken });
  assert.equal(success.result.handoff, 'assigned');
  assert.equal(success.result.attempt.assignmentId, success.result.assignment.id);
  assertRedacted(success, [f.leadToken, worker.workerToken, claimToken]);
});

// An existing worker cannot be replaced by a different identity or reclaim a released task.
test('reuse keeps the invited identity and rejects an assignment receipt after release', async t => {
  const f = await fixture(t);
  const worker = actualWorker('lead-recorded');
  await f.ok('register', { worker });
  const idle = await f.ok('dispatch-status');
  assert.deepEqual(idle.result.idleCandidates, [{ workerId, role, mode: 'lead-recorded' }]);
  assert.deepEqual((await f.ok('dispatch-plan')).result.idleCandidates, idle.result.idleCandidates);

  const request = { ...await prepareInvitation(f, true), claimToken: secret() };
  const wrong = { ...worker, id: 'second-worker' };
  const mismatch = await f.raw('dispatch-bind', { ...request, workerId: wrong.id, worker: wrong });
  assert.equal(mismatch.reply.error.code, 'CONFLICT');
  const success = await f.ok('dispatch-bind', request);
  assert.equal(success.result.assignment.actualExecutor.workerId, workerId);
  assert.deepEqual((await f.ok('dispatch-bind', request)).result, success.result);
  let revision = success.result.task.taskRevision;
  for (const phase of ['implementation', 'waiting-resource', 'integration']) {
    const response = await f.ok('lead-record-report', { taskId, claimToken: request.claimToken,
      action: 'report', taskRevision: revision,
      reportedByWorkerId: workerId, assignmentId: success.result.assignment.id,
      reportEvidenceRefs: evidenceRefs, phase });
    revision = response.result.task.taskRevision;
  }
  await f.ok('release', {
    taskId, taskRevision: revision, writesStopped: true, processStopped: true,
  });
  assert.equal((await f.raw('dispatch-bind', request)).reply.error.code, 'STALE_ASSIGNMENT');
  const status = await f.ok('dispatch-status', { taskId });
  assert.equal(status.result.metrics.counts.claimed, 1);
  assert.equal(status.result.metrics.counts.activeAssignments, 0);
  assert.ok(status.result.metrics.observation.phaseMs.implementation > 0);
  assert.ok(status.result.metrics.observation.phaseMs['waiting-resource'] > 0);
  assert.equal(status.result.metrics.observation.modelUsage, null);
});

// Count concurrent reported work once, excluding gaps, unrelated tasks and unresolved intervals.
test('phase observations use consecutive assignments and bounded elapsed time', () => {
  const mark = (assignmentId, revision, seconds, phase) => ({
    type: 'dispatch-phase', at: new Date(seconds * 1000).toISOString(),
    data: { taskId: assignmentId, assignmentId, revision, phase },
  });
  const events = [mark('a', 3, 0, 'testing'), mark('b', 1, 1, 'implementation'),
    mark('c', 1, 2, 'review'), mark('c', 2, 3, null), mark('a', 4, 4, null),
    mark('b', 2, 5, 'waiting'), mark('b', 4, 8, 'testing'),
    { type: 'return', at: new Date(9000).toISOString(), data: { taskId: 'a' } }];
  const all = summarizePhases(events, undefined, undefined, {
    assignments: ['a', 'b', 'c'].map(id => ({ id, taskId: id, executorKey: 'executor-' + id })),
    truncated: false,
  });
  assert.equal(all.reportedOverlapMs, 3000);
  assert.equal(all.windowMs, 9000);
  assert.equal(all.transitions.return, 1);
  assert.deepEqual(all.phaseMs, { testing: 4000, implementation: 4000, review: 1000 });
  assert.deepEqual(summarizePhases(events, 'a').phaseMs, { testing: 4000 });
  assert.equal(summarizePhases(events, undefined, null).reportedOverlapMs, null);
});

// Never estimate latency from another assignment or a missing event.
test('status omits duration when the retained claim event does not match the assignment', () => {
  const planned = { attemptId, taskId, role, workerId, status: 'planned' };
  const assignmentId = 'allocated';
  const tx = {
    board: { dispatchAttempts: [{ ...planned, status: 'known', assignmentId }] },
    tasks: { get: () => null },
    assignments: { get: () => ({ active: true }), list: () => [] },
    reservations: { list: () => [] },
    workers: { list: () => [] },
    dispatchEvents: () => ({
      events: [
        { type: 'record-dispatch', at: '2026-01-01T00:00:00Z', data: { attempt: planned } },
        { type: 'dispatch-claimed', at: '2026-01-01T00:00:01Z',
          data: { attemptId, assignmentId: 'unrelated' } },
      ],
      truncated: false,
      eventLimit: 600,
    }),
  };
  const status = dispatchStatus(tx, { attemptId });
  assert.deepEqual(status.metrics.timings, [{ attemptId, inviteToClaimMs: null }]);
  assert.equal(status.metrics.timingSampleCount, 0);
});
