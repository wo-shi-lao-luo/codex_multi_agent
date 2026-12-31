// Exercise frozen gates at the public CLI and against retained pre-upgrade task records.
import assert from 'node:assert/strict';
import test from 'node:test';
import { query } from '../../packages/task-board/src/coordination/service.mjs';
import { compositeId } from '../../packages/task-board/src/domain/identity.mjs';
import { executionBinding } from '../../packages/task-board/src/domain/execution.mjs';
import { fixture } from './helpers.mjs';
import { domainFixture } from './domain-fixture.mjs';

const freezeOf = taskId => ({ taskId, gate: 'frozen-submission' });

// Rejected contracts must leave the original tasks and dependency graph intact.
test('new production and mixed-role contracts cannot consume a freeze, including via amendment', async t => {
  const f = await fixture(t);
  await f.task('writer');
  await f.task('other');
  await f.task('consumer');
  const draft = { id: 'probe', title: 'Probe', outcome: 'Inspect the frozen snapshot',
    eligibleRoles: ['team-tester'], sourceRefs: ['fixture/work#probe'],
    acceptanceRefs: ['fixture/accept#probe'], scope: { read: [], write: [] },
    dependencies: [freezeOf('writer')] };
  const before = (await f.ok('inspect')).result;

  for (const patch of [
    { eligibleRoles: ['backend'] },
    { eligibleRoles: ['tester'] },
    { eligibleRoles: ['team-tester', 'backend'] },
    { allowLeadInline: true },
    { dependencies: [freezeOf('writer'), { taskId: 'writer', gate: 'accepted-result' }] },
    { verification: { kind: 'independent-test', subjectTaskId: 'writer' },
      dependencies: [freezeOf('writer'), freezeOf('other')] },
  ]) {
    const reply = await f.raw('add', { task: { ...draft, ...patch } });
    assert.equal(reply.reply.error?.code, 'INVALID_INPUT', JSON.stringify(patch));
  }

  const reply = await f.raw('amend', { taskId: 'consumer', taskRevision: 2,
    expectedInputRevision: 1, reason: 'Attempt to depend on a freeze',
    patch: { dependencies: [freezeOf('writer')] } });
  assert.equal(reply.reply.error?.code, 'INVALID_INPUT');
  assert.deepEqual((await f.ok('inspect')).result, before);

  await f.ok('add', { task: draft });
  const checkBefore = (await f.ok('inspect')).result;
  const roleChange = await f.raw('amend', { taskId: 'probe', taskRevision: 1,
    expectedInputRevision: 1, reason: 'Replace the eligible tester',
    patch: { eligibleRoles: ['backend'] } });
  assert.equal(roleChange.reply.error?.code, 'INVALID_INPUT');
  assert.deepEqual((await f.ok('inspect')).result, checkBefore);
});

// A legacy consumer must be blocked on all three paths without rewriting its row.
test('an approved retained production edge cannot appear ready, schedule, or claim', () => {
  const f = domainFixture();
  f.add('writer');
  f.add('consumer');
  f.submit(f.claim('writer').owner);
  f.run('grant', { taskId: 'consumer', workerId: 'second-worker', approvalRevision: 2 });

  // Seed the old persisted edge without asking the new add/amend boundary to accept it.
  const edge = { id: compositeId('consumer', 'writer'), taskId: 'consumer',
    dependsOnTaskId: 'writer', gate: 'frozen-submission' };
  f.tx.dependencies.put(edge);
  const taskBefore = f.tx.tasks.get('consumer');
  assert.ok(!query(f.tx, 'ready', f.request('ready')).tasks.some(item => item.id === 'consumer'));
  const scheduled = query(f.tx, 'schedule', f.request('schedule', {
    slots: [{ role: 'backend' }], taskIds: ['consumer'],
  }));
  assert.deepEqual(scheduled.selected, []);
  assert.deepEqual(scheduled.blocked, [{ id: 'consumer', reason: 'DEPENDENCY_BLOCKED' }]);
  assert.throws(() => f.claim('consumer', 'second-worker'),
    error => error.code === 'DEPENDENCY_BLOCKED');
  assert.deepEqual(f.tx.assignments.list({ taskId: 'consumer' }), []);
  assert.deepEqual(f.tx.tasks.get('consumer'), taskBefore);
  assert.deepEqual(f.tx.dependencies.get(edge.id), edge);
});

// A previously valid operation ID cannot bypass the current eligibility check.
test('an old claim receipt cannot reauthorize a retained production freeze edge', () => {
  const f = domainFixture();
  f.add('writer');
  f.add('consumer');
  f.submit(f.claim('writer').owner);
  const claimed = f.claim('consumer', 'second-worker');
  const id = compositeId('consumer', 'writer');
  f.tx.dependencies.put({ id, taskId: 'consumer', dependsOnTaskId: 'writer',
    gate: 'frozen-submission' });
  // Model the old allocation's matching binding, so the replay denial must check the gate.
  const record = { ...f.tx.assignments.get(claimed.result.assignment.id),
    ...executionBinding(f.tx, f.tx.tasks.get('consumer')) };
  f.tx.assignments.put(record);
  assert.throws(() => f.replay(claimed), error => error.code === 'DEPENDENCY_BLOCKED');
  assert.deepEqual(f.tx.assignments.get(record.id), record);
});

// A downstream consumer must not inherit an invalid frozen edge through a closed task.
test('an accepted legacy result cannot pass an unauthorized frozen input to downstream work', () => {
  const f = domainFixture();
  f.add('writer');
  f.submit(f.claim('writer').owner);
  f.add('historical', [freezeOf('writer')], 'team-tester');
  f.submit(f.claim('historical', 'check-worker').owner);
  f.run('accept', { taskId: 'historical', gatesSatisfied: true,
    evidenceRefs: ['fixture/check#accepted'] });

  // Model a closed result that an older binary allowed a production task to create.
  const history = { ...f.tx.tasks.get('historical'), eligibleRoles: ['backend'] };
  f.tx.tasks.put(history);
  f.add('consumer', [{ taskId: 'historical', gate: 'accepted-result' }]);
  const scheduled = query(f.tx, 'schedule', f.request('schedule', {
    slots: [{ role: 'backend' }], taskIds: ['consumer'],
  }));
  assert.deepEqual(scheduled.selected, []);
  assert.deepEqual(scheduled.blocked, [{ id: 'consumer', reason: 'DEPENDENCY_BLOCKED' }]);
  assert.deepEqual(f.tx.tasks.get('historical'), history, 'Preserve the closed record and proof');
});

// Matching the first subject must not grant access to an unrelated second freeze.
test('an independent checker cannot consume a retained second frozen edge through its valid subject', () => {
  const f = domainFixture();
  f.add('writer');
  f.add('other');
  f.submit(f.claim('writer').owner);
  f.submit(f.claim('other', 'second-worker').owner);
  f.add('check', [freezeOf('writer')], 'team-tester');
  f.tx.tasks.put({ ...f.tx.tasks.get('check'),
    verification: { kind: 'independent-test', subjectTaskId: 'writer' } });
  f.tx.dependencies.put({ id: compositeId('check', 'other'), taskId: 'check',
    dependsOnTaskId: 'other', gate: 'frozen-submission' });

  assert.throws(() => f.claim('check', 'check-worker'), error => error.code === 'DEPENDENCY_BLOCKED');
  assert.deepEqual(f.tx.assignments.list({ taskId: 'check' }), []);
});
