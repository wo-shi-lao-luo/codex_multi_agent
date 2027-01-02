import test from 'node:test';
import assert from 'node:assert/strict';
import { domainFixture } from './domain-fixture.mjs';
import { dispatchStatus } from '../../packages/task-board/src/coordination/dispatch-helpers.mjs';
import { preview } from '../../packages/task-board/src/orchestration/engine.mjs';
import { schedule } from '../../packages/task-board/src/coordination/schedule.mjs';
import { chooseBatch } from '../../packages/task-board/src/coordination/dispatch-plan.mjs';

const evidenceRefs = ['observed'];
const slots = [{ role: 'backend' }, { role: 'backend' }];
function attempt(index, status = 'planned') {
  return { attemptId: 'id-' + index, role: 'other-' + index, status, evidenceRefs,
    capacityObservation: { available: true, evidenceRefs } };
}
function fullBoard() {
  const f = domainFixture();
  f.tx.board.boardRevision = 12;
  f.add('one');
  f.add('two');
  f.tx.board.dispatchAttempts = Array.from({ length: 100 }, (_, i) => attempt(i));
  return f;
}

// A full old journal must admit new invitations without mutating prior rows or reusing an ID.
test('legacy terminal history stays addressable and does not consume live capacity', () => {
  const { tx, run } = fullBoard();
  const old = tx.board.dispatchAttempts.map((a, i) => i % 2
    ? { ...a, status: 'known', selection: {}, assignmentId: 'a' + i }
    : { ...a, status: 'failed' });
  tx.board.dispatchAttempts = structuredClone(old);
  run('record-dispatch', attempt(100));
  assert.deepEqual(tx.board.dispatchAttempts.slice(0, 100), old);
  assert.throws(() => run('record-dispatch', attempt(0)), { code: 'CONFLICT' });
  const status = dispatchStatus(tx, { attemptId: 'id-1' });
  assert.equal(status.attempts[0].assignmentId, 'a1');
  assert.deepEqual(status.capacity, { limit: 100, used: 1, remaining: 99, retained: 101 });
});

// Mixed in-flight states count globally. At capacity, reconciliation still works and a single
// newly free place must constrain a two-seat preview and the subsequent real reservation.
test('preview, write and recovery agree on outstanding invitations across task filters', () => {
  const { tx, run, add } = fullBoard();
  const rows = tx.board.dispatchAttempts;
  rows[0].status = 'unknown';
  add('awaiting-claim');
  Object.assign(rows[1], { status: 'known', selection: {}, taskId: 'awaiting-claim' });
  const full = schedule(tx, { slots, taskIds: ['one'] });
  assert.equal(full.capacity.remaining, 0);
  assert.deepEqual(full.selected, []);
  assert.equal(full.deferred[0].reason, 'dispatch-capacity');
  assert.throws(() => run('record-dispatch', attempt(101)), { code: 'LIMIT_EXCEEDED' });
  run('record-dispatch', attempt(0, 'failed'));
  const ready = schedule(tx, { slots, taskIds: ['one', 'two'] });
  assert.equal(ready.selected.length, 1);
  assert.equal(ready.deferred[0].reason, 'dispatch-capacity');
  run('dispatch-next', { expectedRevision: 12, taskId: ready.selected[0].id,
    slot: ready.selected[0].slot, role: 'backend', slots, evidenceRefs, attemptId: 'fresh' });
  assert.equal(schedule(tx, { slots }).capacity.remaining, 0);
});

// The Lead does not consume an invitation. Reassign a flexible choice instead of starving a
// specialist-only task when the final delegation seat would otherwise be taken.
test('a small invitation budget preserves eligible Lead work and compatible rematching', () => {
  const items = [
    { id: 'a', options: [0, 2] }, { id: 'b', options: [1] }, { id: 'c', options: [0] },
  ];
  const seats = [...slots, { role: 'lead' }];
  const pick = budget => chooseBatch(items, seats, () => false, Infinity, undefined, budget);
  assert.deepEqual(pick(0).selected, [{ id: 'a', slot: 2 }]);
  assert.deepEqual(pick(1).selected, [{ id: 'a', slot: 2 }, { id: 'b', slot: 1 }]);
  assert.equal(pick(1).deferred[0].reason, 'dispatch-capacity');
  const flexible = [
    { id: 'a', options: [0, 2] }, { id: 'b', options: [1, 2] }, { id: 'c', options: [1] },
  ];
  assert.deepEqual(chooseBatch(flexible, seats, () => false, Infinity, undefined, 2).selected,
    [{ id: 'a', slot: 0 }, { id: 'b', slot: 2 }, { id: 'c', slot: 1 }]);
});

// A pending invitation may be older than every visible timing. Pagination and later
// appends must preserve the full count, exact lookup and the outstanding identity.
test('bounded status pages keep pending IDs and stable history under append', () => {
  const { tx, run } = fullBoard();
  tx.board.dispatchAttempts = [attempt(0),
    ...Array.from({ length: 201 }, (_, i) => attempt(i + 1, 'failed'))];
  const latest = dispatchStatus(tx, {});
  assert.equal(latest.attempts.length, 100);
  assert.equal(latest.metrics.counts.failed, 201);
  assert.deepEqual(latest.pendingIds, ['id-0']);
  run('record-dispatch', attempt(202));
  const middle = dispatchStatus(tx, { before: latest.nextBefore });
  const first = dispatchStatus(tx, { before: middle.nextBefore });
  assert.equal(first.nextBefore, null);
  const all = [first, middle, latest].flatMap(page => page.attempts.map(a => a.attemptId));
  assert.deepEqual(all, Array.from({ length: 202 }, (_, i) => 'id-' + i));
  assert.throws(() => dispatchStatus(tx, { before: -1 }), { code: 'INVALID_INPUT' });
});

// Legacy host results may attach or remove a task on a row older than the page.
// Traversing backward must not skip or repeat any other attempt that still matches.
test('filtered history uses journal positions when an older task association changes', () => {
  for (const attach of [true, false]) {
    const { tx } = fullBoard();
    const filter = { taskId: 'one' };
    const history = Array.from({ length: 103 }, (_, i) => ({ ...attempt(i, 'failed'), ...filter }));
    if (attach) delete history[0].taskId;
    tx.board.dispatchAttempts = history;
    const latest = dispatchStatus(tx, filter);
    if (attach) history[0].taskId = 'one';
    else delete history[0].taskId;
    history.push({ ...attempt(103, 'failed'), ...filter });
    const older = dispatchStatus(tx, { ...filter, before: latest.nextBefore });
    assert.equal(older.nextBefore, null);
    assert.deepEqual(older.attempts.map(row => row.attemptId),
      attach ? ['id-0', 'id-1', 'id-2'] : ['id-1', 'id-2']);
  }
});

// When every invitation is held, the local owner can still integrate. A later release
// should admit exactly one worker in a two-seat orchestration batch without rollback.
test('orchestration keeps Lead work local and reserves only the previewed remote budget', () => {
  const { tx, run } = fullBoard();
  run('register', { worker: { id: 'lead', role: 'lead', mode: 'lead-inline',
    capabilities: ['read', 'write'] } });
  const goalId = 'long-goal';
  const options = { goalId, slots, leadAvailable: true, evidenceRefs, expectedRevision: 12 };
  const packages = ['local', 'remote1', 'remote2'].map(id => ({
    kind: id === 'local' ? 'integration' : 'development',
    task: { id, title: id, outcome: id, sourceRefs: ['source'], acceptanceRefs: ['accept'],
      scope: { read: [], write: [] }, eligibleRoles: [id === 'local' ? 'lead' : 'backend'],
      allowLeadInline: id === 'local' },
  }));
  const plan = run('orchestrate-start', { ...options, packages, contractApproved: true });
  assert.equal(plan.capacity.remaining, 0);
  assert.deepEqual(plan.selected.map(a => a.action), ['lead']);
  const local = run('orchestrate-next', { ...options, leadClaimToken: '39'.repeat(32) });
  assert.equal(local.local.taskId, 'local');
  assert.deepEqual(local.actions, []);
  // With no compatible role the real blocker is the work/slot match, not the journal.
  assert.throws(() => run('orchestrate-next', { ...options, slots: [{ role: 'unrelated' }] }),
    { code: 'NO_READY_TASK' });
  assert.throws(() => run('orchestrate-next', options), { code: 'LIMIT_EXCEEDED' });
  run('record-dispatch', attempt(2, 'failed'));
  const next = preview(tx, options);
  assert.equal(next.capacity.remaining, 1);
  assert.equal(next.selected.length, 1);
  assert.equal(next.deferred[0].reason, 'dispatch-capacity');
  const batch = run('orchestrate-next', options);
  assert.deepEqual(batch.actions.map(action => action.taskId), [next.selected[0].id]);
  assert.equal(preview(tx, options).capacity.remaining, 0);
});
