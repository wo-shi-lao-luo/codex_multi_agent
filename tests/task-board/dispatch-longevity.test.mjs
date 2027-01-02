/** Run a long-lived dispatch journal through the SQLite-backed command path in an isolated project. */
import assert from 'node:assert/strict';
import { mkdir, mkdtemp, rm } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import test from 'node:test';
import { executeBoardCommand } from '../../packages/task-board/src/cli/board-command.mjs';
import { secret, sourcePath } from './helpers.mjs';

const hostId = 'stress-host';
const evidenceRefs = ['fixture/stress-host-observation'];
const capacityObservation = { available: true, evidenceRefs };
const stopped = { writesStopped: true, processStopped: true };
const writer = {
  id: 'original-author', role: 'backend', mode: 'lead-recorded', capabilities: ['write'],
};
const checker = {
  id: 'original-checker', role: 'team-tester', mode: 'lead-proxy', capabilities: ['read'],
};

/** Run the same command handler as the CLI without spawning Node for every transaction. */
async function persistentFixture(t) {
  const parent = sourcePath('_work/task-board/test-fixtures');
  await mkdir(parent, { recursive: true });
  const projectRoot = await mkdtemp(join(parent, 'dispatch-longevity-'));
  const previousGitCeiling = process.env.GIT_CEILING_DIRECTORIES;
  process.env.GIT_CEILING_DIRECTORIES = dirname(projectRoot);
  t.after(async () => {
    if (previousGitCeiling === undefined) delete process.env.GIT_CEILING_DIRECTORIES;
    else process.env.GIT_CEILING_DIRECTORIES = previousGitCeiling;
    await rm(projectRoot, { recursive: true, force: true });
  });
  await mkdir(join(projectRoot, 'src'));
  const location = { projectRoot, boardPath: join(projectRoot, '_work', 'board') };
  const leadToken = secret();
  let generation;
  let commands = 0;
  async function run(operation, request = {}) {
    const reply = await executeBoardCommand(location, operation, {
      operationId: `stress-${++commands}`, actorId: 'lead', leadToken, generation, ...request,
    }, { cwd: projectRoot });
    assert.equal(reply.ok, true, operation);
    if (generation) assert.equal(reply.generation, generation, 'Keep the original Board generation');
    return reply;
  }
  const initialized = await run('initialize');
  generation = initialized.generation;
  for (const worker of [writer, checker]) {
    await run('register', { worker: {
      ...worker, hostId, workerToken: secret(),
      principal: { hostId, agentId: worker.id, evidenceRefs },
    } });
  }
  return { run, boardId: initialized.boardId, commandCount: () => commands };
}

function taskContract(id, worker, fields = {}) {
  return {
    id, title: id, outcome: 'Verified output',
    sourceRefs: ['fixture/work'], acceptanceRefs: ['fixture/check'],
    eligibleRoles: [worker.role],
    scope: { read: [], write: worker === writer ? ['src/output.mjs'] : [] },
    ...fields,
  };
}

function verificationContract(id, subjectTaskId) {
  return taskContract(id, checker, {
    verification: { kind: 'independent-test', subjectTaskId },
    dependencies: [{ taskId: subjectTaskId, gate: 'frozen-submission' }],
  });
}

async function prepare(f, task) {
  return (await f.run('sync-task', { action: 'prepare', contractApproved: true, task })).result.task;
}

/** Schedule, bind, and use the real returned authority for all later reports. */
async function dispatch(f, task, worker) {
  const taskIds = [task.id];
  const slots = [{ role: worker.role, workerId: worker.id }];
  const preview = await f.run('schedule', { taskIds, slots });
  assert.equal(preview.result.selected[0]?.id, task.id, 'The eligible idle seat must be selectable');
  const bindings = {
    attemptId: `invite-${task.id}`, taskId: task.id, role: worker.role, evidenceRefs,
  };
  const reservation = await f.run('dispatch-next', {
    ...bindings, taskIds, slots, slot: 0, expectedRevision: preview.boardRevision,
  });
  assert.equal(reservation.result.attempt.status, 'planned');
  const claimToken = secret();
  const { result } = await f.run('dispatch-bind', {
    ...bindings, workerId: worker.id, hostId, status: 'known', capacityObservation,
    taskRevision: task.taskRevision, approvalRevision: task.approvalRevision, claimToken,
  });
  assert.equal(result.assignment.workerId, worker.id);
  return { ...result, claimToken, attemptId: bindings.attemptId };
}

async function submitAndRelease(f, binding, inputRevision) {
  const taskId = binding.task.id;
  const operation = binding.assignment.workerId === writer.id
    ? 'lead-record-report' : 'lead-proxy-report';
  const result = await f.run(operation, {
    action: 'submit', reportedByWorkerId: binding.assignment.workerId,
    taskId, taskRevision: binding.task.taskRevision, assignmentId: binding.assignment.id,
    claimToken: binding.claimToken, inputRevision, evidenceRefs, reportEvidenceRefs: evidenceRefs,
    ...stopped,
  });
  assert.equal(result.result.task.state, 'submitted');
  const { result: released } = await f.run('release', {
    taskId, taskRevision: result.result.task.taskRevision, ...stopped,
  });
  assert.equal(released.task.cleanupPending, false);
  return released.task;
}

async function accept(f, task) {
  const { result } = await f.run('accept', {
    taskId: task.id, taskRevision: task.taskRevision, gatesSatisfied: true, evidenceRefs,
    checkResults: [],
  });
  assert.equal(result.task.state, 'closed');
}

async function exactAttempt(f, attemptId) {
  const { result } = await f.run('dispatch-status', { attemptId });
  assert.equal(result.attempts.length, 1);
  assert.equal(result.attempts[0].attemptId, attemptId);
  return result.attempts[0];
}

// At the old 100-attempt limit, a released author can take a new repair and the original
// independent checker can recheck the fresh freeze. Both old and new attempts remain queryable.
test('retained dispatch history survives a long session, original-author repair and checker recheck',
  async t => {
    const f = await persistentFixture(t);
    let firstAttempt;
    async function completeRoutine(index) {
      const task = await prepare(f, taskContract(`routine-${index}`, checker));
      const claim = await dispatch(f, task, checker);
      const released = await submitAndRelease(f, claim, `result-${index}`);
      await accept(f, released);
      firstAttempt ??= claim.attemptId;
    }

    for (let index = 0; index < 98; index++) await completeRoutine(index);
    const subject = await prepare(f, taskContract('repair-subject', writer));
    const original = await dispatch(f, subject, writer);
    const originalFreeze = await submitAndRelease(f, original, 'subject-v1');
    const firstCheck = await prepare(f, verificationContract('original-check', subject.id));
    const originalCheck = await dispatch(f, firstCheck, checker);
    await submitAndRelease(f, originalCheck, 'check-v1');

    // Each read opens the same on-disk Board anew. The old journal is full and every claim stopped.
    const before = await f.run('dispatch-status');
    assert.equal(before.boardId, f.boardId);
    assert.equal(before.result.metrics.counts.claimed, 100);
    assert.equal(before.result.metrics.counts.activeAssignments, 0);
    const earliest = await exactAttempt(f, firstAttempt);
    const originalAttempt = await exactAttempt(f, original.attemptId);

    const repairAttemptId = 'repair-of-subject';
    const repairToken = secret();
    const { result: repair } = await f.run('resume-repair', {
      taskId: subject.id, taskRevision: originalFreeze.taskRevision,
      expectedApprovalRevision: originalFreeze.approvalRevision,
      expectedInputRevision: originalFreeze.inputRevision,
      expectedRevision: before.boardRevision, attemptId: repairAttemptId,
      workerId: writer.id, hostId, role: writer.role, reason: 'Correct the original output',
      claimToken: repairToken, evidenceRefs, capacityObservation,
    });
    assert.equal(repair.assignment.workerId, original.assignment.workerId);
    assert.notEqual(repair.assignment.id, original.assignment.id);
    const repairedFreeze = await submitAndRelease(f, { ...repair, claimToken: repairToken },
      'subject-v2');
    assert.ok(repairedFreeze.freezeRevision > originalFreeze.freezeRevision);

    const secondCheck = await prepare(f, verificationContract('returning-check', subject.id));
    const revision = (await f.run('schedule')).boardRevision;
    const recheckInput = {
      taskId: secondCheck.id, taskRevision: secondCheck.taskRevision,
      approvalRevision: secondCheck.approvalRevision, attemptId: 'check-repaired-subject',
      subjectFreezeRevision: repairedFreeze.freezeRevision, previousTaskId: firstCheck.id,
      workerId: checker.id, hostId, role: checker.role, claimToken: secret(), evidenceRefs,
    };
    const { result: recheck } = await f.run('recheck-start', {
      ...recheckInput, expectedRevision: revision, capacityObservation,
    });
    assert.equal(recheck.assignment.workerId, originalCheck.assignment.workerId);
    assert.notEqual(recheck.assignment.id, originalCheck.assignment.id);
    await f.run('recheck-finish', {
      ...recheckInput, assignmentId: recheck.assignment.id, taskRevision: recheck.task.taskRevision,
      inputRevision: 'check-v2', ...stopped,
    });
    const checked = (await f.run('show', { taskId: secondCheck.id })).result;
    assert.equal(checked.submissions[0].inputBindings[0].gateRevision, repairedFreeze.freezeRevision);
    assert.equal(checked.assignment, null);

    // Retain several hundred completed records, including entries older than the metrics window.
    for (let index = 98; index < 316; index++) await completeRoutine(index);
    const after = await f.run('dispatch-status');
    assert.equal(after.boardId, before.boardId);
    assert.equal(after.result.capacity.retained, 320);
    assert.equal(after.result.capacity.used, 0);
    assert.equal(after.result.capacity.remaining, after.result.capacity.limit);
    assert.equal(after.result.metrics.counts.activeAssignments, 0);
    assert.deepEqual(await exactAttempt(f, firstAttempt), earliest);
    assert.deepEqual(await exactAttempt(f, original.attemptId), originalAttempt);
    assert.equal((await exactAttempt(f, repairAttemptId)).assignmentId, repair.assignment.id);
    assert.equal((await exactAttempt(f, recheckInput.attemptId)).assignmentId, recheck.assignment.id);
    const earlyTask = (await f.run('show', { taskId: 'routine-0', history: true })).result;
    assert.equal(earlyTask.task.state, 'closed');
    assert.ok(earlyTask.history.items.some(item => item.type === 'dispatch-claimed' &&
      item.data.attemptId === firstAttempt));
    t.diagnostic(`320 dispatches in one SQLite Board via ${f.commandCount()} commands`);
  });
