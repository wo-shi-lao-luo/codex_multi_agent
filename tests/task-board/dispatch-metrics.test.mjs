/** Cover sparse dispatch reports, executor identity, timing provenance and the real audit limit. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { dispatchStatus } from '../../packages/task-board/src/coordination/dispatch-helpers.mjs';
import { summarizePhases } from '../../packages/task-board/src/coordination/dispatch-metrics.mjs';
import { openBoard } from '../../packages/task-board/src/storage/index.mjs';
import { fixture } from './helpers.mjs';

function event(type, ms, data, operationId) {
  return { type, at: new Date(ms).toISOString(), data, operationId };
}

function assignment(id, executorKey = `executor-${id}`) {
  return { id, taskId: `task-${id}`, executorKey };
}

function checkpoint(row, revision, ms, phase, operationId) {
  return event('dispatch-phase', ms, {
    assignmentId: row.id, taskId: row.taskId, revision, phase,
  }, operationId);
}

test('36 checker submissions and a paired Lead interval leave overlap unknown', () => {
  const lead = assignment('lead');
  const checkers = Array.from({ length: 36 }, (_, index) => assignment(`check-${index}`));
  const events = [checkpoint(lead, 1, 0, 'integration'),
    ...checkers.map((row, index) => checkpoint(row, 2, index + 1, null)),
    checkpoint(lead, 2, 1000, null)];
  const result = summarizePhases(events, undefined, undefined, {
    assignments: [lead, ...checkers], truncated: false,
  });
  assert.equal(result.scope, 'board');
  assert.equal(result.assignmentCount, 37);
  assert.equal(result.pairedAssignmentCount, 1);
  assert.equal(result.workingExecutorCount, 1);
  assert.deepEqual(result.phaseMs, { integration: 1000 });
  assert.equal(result.reportedOverlapMs, null);
  assert.equal(result.overlapState, 'unknown');
  assert.equal(result.modelUsage, null);
});

test('overlap counts distinct executors once and accepts positive partial evidence', () => {
  const first = assignment('first');
  const alias = assignment('alias', first.executorKey);
  const second = assignment('second');
  const events = [checkpoint(first, 1, 0, 'testing'), checkpoint(alias, 1, 50, 'review'),
    checkpoint(second, 1, 200, 'integration'), checkpoint(first, 2, 300, null),
    checkpoint(second, 2, 500, null), checkpoint(alias, 2, 600, null)];
  const options = { assignments: [first, alias, second], truncated: true };
  const result = summarizePhases(events, undefined, undefined, options);
  assert.equal(result.reportedOverlapMs, 300);
  assert.equal(result.overlapState, 'observed');
  assert.equal(result.workingExecutorCount, 2);
  assert.equal(result.truncated, true);

  const aliasEvents = events.filter(row => row.data.assignmentId !== second.id);
  const aliasOnly = summarizePhases(aliasEvents, undefined, undefined, {
    assignments: [first, alias], truncated: false,
  });
  assert.equal(aliasOnly.workingExecutorCount, 1);
  assert.equal(aliasOnly.reportedOverlapMs, null);

  const scoped = summarizePhases(events, first.taskId, undefined, options);
  assert.equal(scoped.scope, 'task');
  assert.equal(scoped.eventCount, 2);
  assert.equal(scoped.assignmentCount, 1);
  assert.equal(scoped.windowMs, 300);
  assert.equal(scoped.reportedOverlapMs, null);
});

test('zero requires distinct paired executors and no detected gaps in the observation', () => {
  const first = assignment('first');
  const second = assignment('second');
  const events = [checkpoint(first, 1, 0, 'testing'), checkpoint(first, 2, 200, null),
    checkpoint(second, 1, 200, 'verification'), checkpoint(second, 2, 400, null)];
  const options = { assignments: [first, second], truncated: false };
  const observed = summarizePhases(events, undefined, undefined, options);
  assert.equal(observed.overlapState, 'none-observed');
  assert.equal(observed.reportedOverlapMs, 0);

  const truncated = summarizePhases(events, undefined, undefined, { ...options, truncated: true });
  assert.equal(truncated.overlapState, 'unknown');
  assert.equal(truncated.reportedOverlapMs, null);

  const openWork = [...events, checkpoint(second, 3, 500, 'retest')];
  const incomplete = summarizePhases(openWork, undefined, undefined, options);
  assert.equal(incomplete.overlapState, 'unknown');
  assert.equal(incomplete.reportedOverlapMs, null);
});

function queryStatus(events, attempt, row) {
  const tx = {
    board: { dispatchAttempts: [attempt] },
    tasks: { get: () => null },
    assignments: { get: () => row, list: () => [row] },
    reservations: { list: () => [] },
    workers: { list: () => [] },
    dispatchEvents: () => ({ events, truncated: false, eventLimit: 600 }),
  };
  return dispatchStatus(tx, { attemptId: attempt.attemptId }).metrics;
}

test('same-commit recheck has no measured binding or claim time and no inferred phase', () => {
  const row = assignment('recheck');
  const { taskId, id: assignmentId } = row;
  const attemptId = 'recheck-invite';
  const attempt = { attemptId, taskId, status: 'known', assignmentId };
  const operationId = 'recheck-start';
  const events = [
    event('record-dispatch', 100, { attempt: { ...attempt, status: 'planned' } }, operationId),
    event('record-dispatch', 100, { attempt }, operationId),
    event('dispatch-claimed', 100, { attemptId, taskId, assignmentId }, operationId),
    checkpoint(row, 2, 600, null, 'recheck-finish'),
  ];
  const status = queryStatus(events, attempt, row);
  const atomic = { elapsedMs: null, state: 'same-commit' };
  assert.deepEqual(status.boardTimings, [{
    attemptId, inviteToBind: atomic, inviteToClaim: atomic, bindToClaim: atomic,
    claimToFirstPhaseReport: { elapsedMs: null, state: 'unknown' },
  }]);
  assert.deepEqual(status.timings, [{ attemptId, inviteToClaimMs: null }]);
  assert.equal(status.timingSampleCount, 0);
  assert.equal(status.hostTimingSource, null);
  assert.equal(status.observation.scope, 'attempt');
  assert.equal(status.observation.reportedOverlapMs, null);
});

test('separate commits measure Board invitation, confirmation, claim and first report', () => {
  const row = assignment('direct');
  const { taskId, id: assignmentId } = row;
  const attemptId = 'direct-invite';
  const attempt = { attemptId, taskId, status: 'known', assignmentId };
  const events = [
    event('record-dispatch', 100, { attempt: { ...attempt, status: 'planned' } }, 'invite'),
    event('record-dispatch', 100, { attempt }, 'confirm'),
    event('dispatch-claimed', 150, { attemptId, taskId, assignmentId }, 'claim'),
    checkpoint(row, 2, 600, 'testing', 'report'),
  ];
  const result = queryStatus(events, attempt, row);
  assert.deepEqual(result.boardTimings, [{
    attemptId,
    inviteToBind: { elapsedMs: 0, state: 'observed' },
    inviteToClaim: { elapsedMs: 50, state: 'observed' },
    bindToClaim: { elapsedMs: 50, state: 'observed' },
    claimToFirstPhaseReport: { elapsedMs: 450, state: 'observed' },
  }]);
  assert.equal(result.timingSampleCount, 1);
  assert.equal(result.hostTimingSource, null);
});

test('CLI truncation distinguishes exactly 600 audits from a board-wide truncated prefix', async t => {
  const f = await fixture(t);
  function seed(operationId, count, taskId) {
    const board = openBoard({ projectRoot: f.project, boardPath: f.board });
    try {
      const request = { operationId, generation: board.metadata().generation };
      board.transactOperation({ request, requestHash: 'a'.repeat(64), operation: 'fixture' }, tx => {
        for (let index = 0; index < count; index++) tx.audit('return', { taskId });
      });
    } finally {
      board.close();
    }
  }

  seed('seed-one', 600, 'older');
  const exact = (await f.ok('dispatch-status')).result.metrics.observation;
  assert.equal(exact.eventLimit, 600);
  assert.equal(exact.eventCount, 600);
  assert.equal(exact.truncated, false);

  seed('seed-two', 1, 'newer');
  const scoped = (await f.ok('dispatch-status', { taskId: 'older' })).result.metrics.observation;
  assert.equal(scoped.scope, 'task');
  assert.equal(scoped.eventCount, 599);
  assert.equal(scoped.truncated, true);
  assert.equal(scoped.reportedOverlapMs, null);
});
