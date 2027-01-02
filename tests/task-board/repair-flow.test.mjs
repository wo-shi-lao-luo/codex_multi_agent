/** Exercise stopped-submission repair through the real CLI, transaction and claim gates. */
import assert from 'node:assert/strict';
import test from 'node:test';
import { assertRedacted, fixture, invite, secret } from './helpers.mjs';
import { domainFixture } from './domain-fixture.mjs';
import { preparedManualAcceptance } from '../../packages/task-board/src/coordination/acceptance.mjs';

const taskId = 'repair-example';
const goalId = 'repair-goal';
const role = 'backend';
const workerId = 'original-writer';
const hostId = 'fixture-host';
const evidenceRefs = ['fixture/repair-observation'];

async function submittedRepair(t, { managed = false, goal = false, writesStopped = true } = {}) {
  const f = await fixture(t);
  await f.ok('register', {
    worker: {
      id: workerId, hostId, role, mode: 'lead-recorded', capabilities: ['write'],
      principal: { hostId, agentId: workerId, evidenceRefs },
    },
  });
  const task = {
    id: taskId, title: 'Repairable work', outcome: 'Verified output',
    sourceRefs: ['fixture/work'], acceptanceRefs: ['fixture/check'],
    eligibleRoles: [role], scope: { read: [], write: ['src/work.mjs'] },
  };
  const claimToken = secret();
  let assigned;
  if (goal) {
    const slots = [{ role, workerId }];
    const started = await f.ok('orchestrate-start', {
      goalId, wipLimit: 1, contractApproved: true, slots,
      packages: [
        { kind: 'development', task: { ...task, priority: 2 } },
        { kind: 'development', task: {
          ...task, id: 'goal-neighbor', scope: { read: [], write: [] },
        } },
      ],
    });
    const next = await f.ok('orchestrate-next', {
      goalId, expectedRevision: started.boardRevision, slots, evidenceRefs,
    });
    const [dispatch] = next.result.actions;
    assert.equal(dispatch.taskId, taskId);
    ({ result: assigned } = await f.ok('orchestrate-bind', {
      ...dispatch, goalId, hostId, workerId, status: 'known', claimToken, evidenceRefs,
      capacityObservation: { available: true, evidenceRefs },
    }));
  } else {
    if (managed) {
      await f.ok('sync-task', { action: 'prepare', contractApproved: true, task });
      await invite(f, taskId, workerId, role, hostId);
    } else {
      await f.ok('add', { task });
      await f.ok('approve', { taskId, taskRevision: 1 });
    }
    await f.grant(workerId, taskId);
    ({ result: assigned } = await f.ok('assign', {
      taskId, taskRevision: 2, workerId, claimToken,
    }));
  }
  const report = { taskId, reportedByWorkerId: workerId, assignmentId: assigned.assignment.id,
    claimToken, reportEvidenceRefs: evidenceRefs };
  const { result: { task: submitted } } = await f.ok('lead-record-report', {
    ...report, action: 'submit', taskRevision: assigned.task.taskRevision,
    inputRevision: 'fixture-input', evidenceRefs, writesStopped, processStopped: true,
  });
  const { result: { task: released } } = await f.ok('release', {
    taskId, taskRevision: submitted.taskRevision, writesStopped: true, processStopped: true,
  });
  const request = {
    operationId: 'resume-repair-once', taskId, taskRevision: released.taskRevision,
    expectedApprovalRevision: released.approvalRevision, expectedInputRevision: released.inputRevision,
    workerId, hostId, role, claimToken: secret(), reason: 'Correct the submitted output', evidenceRefs,
    ...((managed || goal) && { attemptId: 'new-repair-invitation',
      expectedRevision: (await f.ok('schedule')).result.revision,
      capacityObservation: { available: true, evidenceRefs } }),
  };
  return { f, report, released, request };
}

test('repair reserves the released paths for the original recorded worker with a fresh credential',
  async t => {
    const { f, report, released, request } = await submittedRepair(t);
    const returned = await f.raw('return', {
      taskId, taskRevision: released.taskRevision, reason: request.reason,
    });
    assert.equal(returned.reply.error.code, 'RESOURCE_REACQUIRE_REQUIRED');
    const { repair } = returned.reply.error.details;
    assert.equal(repair.operation, 'resume-repair');
    assert.equal(repair.workerId, workerId);
    assert.equal(repair.taskRevision, released.taskRevision);
    assert.deepEqual(repair.requiredResources, { paths: 1, named: 0 });
    assertRedacted(repair, [f.leadToken, report.claimToken, request.claimToken]);
    const { result: shown } = await f.ok('show', { taskId });
    assert.deepEqual(shown.task.repair, repair);

    const repaired = await f.ok('resume-repair', request);
    const { task, assignment } = repaired.result;
    assert.equal(task.state, 'running');
    assert.equal(task.approvalRevision, released.approvalRevision);
    assert.equal(task.inputRevision, released.inputRevision);
    assert.equal(task.executionRevision, released.executionRevision);
    assert.ok(task.freezeRevision > released.freezeRevision);
    assert.equal(task.resultValid, false);
    assert.equal(assignment.workerId, workerId);
    assert.notEqual(assignment.id, report.assignmentId);
    assertRedacted(repaired, [f.leadToken, report.claimToken, request.claimToken]);

    const retired = await f.raw('lead-record-report', {
      ...report, action: 'report', taskRevision: task.taskRevision, progress: 'obsolete owner',
    });
    assert.equal(retired.reply.error.code, 'STALE_ASSIGNMENT');
    const oldCredential = await f.raw('lead-record-report', {
      ...report, assignmentId: assignment.id, action: 'report',
      taskRevision: task.taskRevision, progress: 'obsolete credential',
    });
    assert.equal(oldCredential.reply.error.code, 'UNAUTHORIZED');
    const accepted = await f.raw('accept', {
      taskId, taskRevision: task.taskRevision, gatesSatisfied: true, evidenceRefs,
    });
    assert.equal(accepted.reply.ok, false);
    const resubmitted = await f.ok('lead-record-report', {
      ...report, assignmentId: assignment.id, claimToken: request.claimToken, action: 'submit',
      taskRevision: task.taskRevision, inputRevision: 'fixture-repaired-input', evidenceRefs,
      writesStopped: true, processStopped: true,
    });
    assert.equal(resubmitted.result.task.state, 'submitted');
    assert.ok(resubmitted.result.task.freezeRevision > task.freezeRevision);
  });

test('repair uses the observed managed seat and claims a new dispatch instead of reusing the old one',
  async t => {
    const { f, request, report } = await submittedRepair(t, { managed: true });
    const { result: before } = await f.ok('dispatch-status', { taskId });
    const repaired = await f.ok('resume-repair', request);
    const { result: after } = await f.ok('dispatch-status', { taskId });
    assert.deepEqual(after.attempts[0], before.attempts[0]);
    assert.equal(after.attempts[0].assignmentId, report.assignmentId);
    assert.equal(after.attempts[0].assignmentActive, false);
    assert.equal(after.attempts[1].attemptId, request.attemptId);
    assert.equal(after.attempts[1].assignmentId, repaired.result.assignment.id);
    assert.equal(after.attempts[1].assignmentActive, true);
    assert.equal(after.attempts[1].workerId, workerId);

    const replay = await f.raw('resume-repair', request);
    assert.equal(replay.reply.error.code, 'CONFLICT');
    assert.deepEqual((await f.ok('dispatch-status', { taskId })).result, after);
  });

test('invalid repair authority and credential attempts leave the released submission intact',
  async t => {
    const { f, report, released, request } = await submittedRepair(t);
    const { result: snapshot } = await f.ok('inspect');
    const cases = [
      [{ actorId: workerId, leadToken: undefined }, 'UNAUTHORIZED'],
      [{ workerId: 'substitute-writer' }, 'UNAUTHORIZED'],
      [{ hostId: 'substitute-host' }, 'UNAUTHORIZED'],
      [{ role: 'substitute-role' }, 'UNAUTHORIZED'],
      [{ expectedApprovalRevision: released.approvalRevision + 1 }, 'UNAUTHORIZED'],
      [{ expectedInputRevision: released.inputRevision + 1 }, 'CONFLICT'],
      [{ taskRevision: released.taskRevision - 1 }, 'CONFLICT'],
      [{ claimToken: report.claimToken }, 'INVALID_INPUT'],
    ];
    for (const [overrides, code] of cases) {
      const denied = await f.raw('resume-repair', { ...request, ...overrides });
      assert.equal(denied.reply.error.code, code, JSON.stringify(denied.reply));
      assert.deepEqual((await f.ok('inspect')).result, snapshot);
    }
  });

test('release alone cannot turn an unverified stop at submission into a repair freeze', async t => {
  const { f, request } = await submittedRepair(t, { writesStopped: false });
  const { result: before } = await f.ok('show', { taskId });
  assert.equal(before.task.repair, null);
  const response = await f.raw('resume-repair', request);
  assert.equal(response.reply.error.code, 'RESOURCE_REACQUIRE_REQUIRED');
  assert.deepEqual((await f.ok('show', { taskId })).result, before);
});

test('a competing reservation rolls back repair and keeps its old freeze and original ownership',
  async t => {
    const { f, request } = await submittedRepair(t);
    await f.worker('other-writer');
    await f.task('competitor', 'src/work.mjs');
    await f.grant('other-writer', 'competitor');
    const held = await f.claim('other-writer', 'competitor');
    assert.equal(held.code, 0, JSON.stringify(held.reply));

    const { result: before } = await f.ok('inspect');
    const denied = await f.raw('resume-repair', request);
    assert.equal(denied.reply.error.code, 'SCOPE_CONFLICT');
    assert.deepEqual((await f.ok('inspect')).result, before);
    const exact = await f.ok('show', { taskId });
    assert.equal(exact.result.task.state, 'submitted');
    assert.equal(exact.result.assignment, null);

    await f.ok('release', {
      taskId: 'competitor', taskRevision: held.reply.result.task.taskRevision,
      writesStopped: true, processStopped: true,
    });
    const repaired = await f.ok('resume-repair', request);
    assert.equal(repaired.result.assignment.workerId, workerId);
  });

test('missing managed capacity evidence does not invalidate the freeze or record an invitation',
  async t => {
    const { f, request } = await submittedRepair(t, { managed: true });
    const { result: before } = await f.ok('dispatch-status', { taskId });
    const { result: snapshot } = await f.ok('inspect');
    const denied = await f.raw('resume-repair', {
      ...request, capacityObservation: { available: false, evidenceRefs },
    });
    assert.equal(denied.reply.error.code, 'INVALID_INPUT');
    assert.deepEqual((await f.ok('inspect')).result, snapshot);
    assert.deepEqual((await f.ok('dispatch-status', { taskId })).result, before);
  });

test('goal repair uses the existing WIP selection and rolls back when another package wins',
  async t => {
    const { f, request } = await submittedRepair(t, { goal: true });
    await f.grant(workerId, 'goal-neighbor');
    const neighbor = await f.ok('amend', {
      taskId: 'goal-neighbor', taskRevision: 2, expectedInputRevision: 1,
      patch: { priority: 1 }, reason: 'The adjacent package now comes first',
    });
    const { result: before } = await f.ok('inspect');
    const denied = await f.raw('resume-repair', { ...request, expectedRevision: neighbor.boardRevision });
    assert.equal(denied.reply.error.code, 'CONFLICT');
    assert.match(denied.reply.error.message, /goal scheduler/);
    assert.deepEqual((await f.ok('inspect')).result, before);
    const status = await f.ok('orchestrate-status', { goalId });
    assert.deepEqual(status.result.submitted, [taskId]);
    assert.equal(status.result.pending.length, 0);

    const ready = await f.ok('amend', {
      taskId: 'goal-neighbor', taskRevision: neighbor.result.task.taskRevision, expectedInputRevision: 1,
      patch: { priority: 0 }, reason: 'The original repair is ready to resume',
    });
    const repaired = await f.ok('resume-repair', { ...request, expectedRevision: ready.boardRevision });
    assert.equal(repaired.result.assignment.workerId, workerId);
    const updated = await f.ok('orchestrate-status', { goalId, slots: [{ role }] });
    assert.equal(updated.result.inProgress, 1);
    assert.deepEqual(updated.result.assigned, [{ taskId, workerId, active: true }]);
    assert.equal(updated.result.selected.length, 0);
    assert.equal(updated.result.deferred[0].reason, 'wip-limit');
  });

test('managed direct repair keeps the separately authenticated claim requirement', async t => {
  const f = await fixture(t);
  const workerToken = secret();
  await f.ok('register', {
    worker: {
      id: workerId, hostId, role, mode: 'direct', capabilities: ['write'], workerToken,
      principal: { hostId, agentId: workerId, evidenceRefs },
    },
  });
  await f.ok('sync-task', {
    action: 'prepare', contractApproved: true,
    task: {
      id: taskId, title: 'Direct writer', outcome: 'Verified output',
      sourceRefs: ['fixture/work'], acceptanceRefs: ['fixture/check'],
      eligibleRoles: [role], scope: { read: [], write: ['src/direct.mjs'] },
    },
  });
  await invite(f, taskId, workerId, role, hostId);
  await f.grant(workerId, taskId);
  const claimToken = secret();
  const credentials = { actorId: workerId, workerToken, claimToken, taskId };
  const { result: assigned } = await f.ok('claim', { ...credentials, taskRevision: 2 });
  const { result: { task: submitted } } = await f.ok('submit', {
    ...credentials, taskRevision: assigned.task.taskRevision, assignmentId: assigned.assignment.id,
    evidenceRefs, inputRevision: 'direct-fixture-input', writesStopped: true, processStopped: true,
  });
  const released = await f.ok('release', {
    taskId, taskRevision: submitted.taskRevision, writesStopped: true, processStopped: true,
  });
  const { result: before } = await f.ok('dispatch-status', { taskId });
  const denied = await f.raw('resume-repair', {
    taskId, workerId, role, hostId, taskRevision: released.result.task.taskRevision,
    expectedApprovalRevision: submitted.approvalRevision,
    expectedInputRevision: submitted.inputRevision, expectedRevision: released.boardRevision,
    reason: 'Protect the direct worker claim', evidenceRefs, claimToken: secret(),
    attemptId: 'would-bypass-direct-claim', capacityObservation: { available: true, evidenceRefs },
  });
  assert.equal(denied.reply.error.code, 'RECOVERY_REQUIRED');
  assert.match(denied.reply.error.message, /separate authenticated worker claim/);
  assert.deepEqual((await f.ok('dispatch-status', { taskId })).result, before);
});

test('an original inline Lead can repair a released goal package through a fresh WIP selection',
  async t => {
    const f = await fixture(t);
    await f.ok('register', {
      worker: { id: 'lead', role: 'lead', mode: 'lead-inline', capabilities: ['write'] },
    });
    const started = await f.ok('orchestrate-start', {
      goalId, wipLimit: 1, contractApproved: true, leadAvailable: true,
      serialReason: 'One local integration package', recheckAt: 'After the freeze',
      packages: [{
        kind: 'integration',
        task: {
          id: taskId, title: 'Inline integration', outcome: 'Verified result',
          sourceRefs: ['fixture/work'], acceptanceRefs: ['fixture/check'],
          eligibleRoles: [role], allowLeadInline: true,
          scope: { read: [], write: ['src/integrated.mjs'] },
        },
      }],
    });
    const original = secret();
    const bound = await f.ok('orchestrate-next', {
      goalId, expectedRevision: started.boardRevision, leadAvailable: true,
      leadClaimToken: original, slots: [], evidenceRefs,
    });
    const submitted = await f.ok('orchestrate-result', {
      goalId, release: true, report: {
        ...bound.result.local, workerId: 'lead', claimToken: original, action: 'submit',
        writesStopped: true, processStopped: true, evidenceRefs, inputRevision: 'inline-fixture-input',
      },
    });
    const repaired = await f.ok('resume-repair', {
      ...submitted.result.receipt, workerId: 'lead', role: 'lead', hostId: null,
      expectedRevision: submitted.boardRevision, expectedInputRevision: 1,
      expectedApprovalRevision: 2, claimToken: secret(),
      reason: 'Recheck integration output', evidenceRefs,
    });
    assert.equal(repaired.result.task.state, 'running');
    assert.equal(repaired.result.assignment.workerId, 'lead');
    assert.notEqual(repaired.result.assignment.id, bound.result.local.assignmentId);
  });

test('repair supersedes prepared human acceptance and preserves the local confirmation requirement',
  () => {
    const f = domainFixture();
    f.tx.board.sessionProfile = { hostId: 'manual-acceptance-fixture' };
    f.run('register', {
      worker: { id: 'lead', role: 'lead', mode: 'lead-inline', capabilities: ['write'] },
    });
    f.run('add', { task: {
      id: taskId, title: 'Manual approval', outcome: 'Verified output', eligibleRoles: [role],
      allowLeadInline: true, sourceRefs: ['fixture/work'], acceptanceRefs: ['fixture/check'],
      scope: { read: [], write: ['src/human.mjs'] },
    } });
    const { task: approved } = f.run('approve', { taskId });
    const approvalRevision = approved.approvalRevision;
    f.run('grant', { taskId, workerId: 'lead', approvalRevision });
    const original = secret();
    const { assignment } = f.run('lead-inline-assign', {
      taskId, approvalRevision, claimToken: original,
    });
    const submission = { action: 'submit', taskId, writesStopped: true, processStopped: true,
      evidenceRefs, inputRevision: 'before-repair' };
    f.run('lead-inline-report', { ...submission, assignmentId: assignment.id, claimToken: original });
    f.run('release', { taskId, writesStopped: true, processStopped: true });
    const acceptance = { taskId, evidenceRefs };
    const prepared = f.run('request-manual-acceptance', acceptance);
    const previous = preparedManualAcceptance(f.tx, prepared.task).validated.submission;

    const fresh = secret();
    const resumed = f.run('resume-repair', {
      taskId, workerId: 'lead', role: 'lead', claimToken: fresh, evidenceRefs,
      expectedApprovalRevision: approvalRevision,
    });
    const replacement = f.run('lead-inline-report', {
      ...submission, assignmentId: resumed.assignment.id, claimToken: fresh,
      inputRevision: 'after-repair',
    });
    assert.throws(() => preparedManualAcceptance(f.tx, replacement.task),
      /prepared submission was superseded/);
    assert.throws(() => f.run('accept', { ...acceptance, gatesSatisfied: true }),
      /requires local human confirmation/);

    f.run('release', { taskId, writesStopped: true, processStopped: true });
    const refreshed = f.run('request-manual-acceptance', acceptance);
    const current = preparedManualAcceptance(f.tx, refreshed.task).validated.submission;
    assert.notEqual(current.id, previous.id);
    assert.equal(current.assignmentId, resumed.assignment.id);
  });
