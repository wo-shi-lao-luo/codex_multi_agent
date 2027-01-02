/** CLI regressions for development, integration and retesting against a real isolated Board. */
import { mkdir, stat, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import test from 'node:test';
import assert from 'node:assert/strict';

import { fixture, secret } from './helpers.mjs';

const role = 'team-backend-engineer';

const evidenceRefs = ['fixture/api', 'fixture/render'];

function contract(id, fields = {}) {
  return { id, title: id, outcome: 'Usable slice', eligibleRoles: [role],
    sourceRefs: ['fixture/spec'], acceptanceRefs: ['fixture/checks'],
    scope: { read: [], write: ['src/' + id + '.mjs'] }, ...fields };
}

async function prepare(f, task) {
  await f.ok('sync-task', { action: 'prepare', contractApproved: true, task });
}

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

// A newly created directory cannot silently turn a file grant into a subtree.
test('report explains a file becoming a directory and clears on valid recovery', async t => {
  const f = await fixture(t);
  const taskId = 'writer';
  await prepare(f, contract(taskId, { sharedCheckoutWrites: true }));
  const active = await start(f, taskId, role, 'lead-recorded');
  const file = join(f.project, 'src/writer.mjs');
  await mkdir(file, { recursive: true });
  const report = async () => (await f.ok('sync-task', { ...active, action: 'report',
    workerId: taskId, reportEvidenceRefs: evidenceRefs })).result.task;
  const blocked = await report();
  assert.equal(blocked.state, 'blocked');
  assert.equal(blocked.blockedReason.reasonCode, 'SHARED_WRITE_NOT_FILE');
  assert.equal(blocked.blockedReason.scopeIndex, 0);
  assert.ok(!JSON.stringify(blocked.blockedReason).includes(f.project));
  active.taskRevision = blocked.taskRevision;
  await rm(file, { recursive: true });
  await writeFile(file, 'ok');
  assert.equal((await report()).state, 'running');
  assert.equal((await f.ok('show', { taskId })).result.task.blockedReason, undefined);
});

// Output is assigned, never caller-selected. A released credential cannot provision it again.
test('assignment has private scratch space outside its source grant', async t => {
  const f = await fixture(t);
  for (const id of ['dev1', 'dev2']) await prepare(f, contract(id, { sharedCheckoutWrites: true }));
  const roots = new Set();
  for (const id of ['dev1', 'dev2']) {
    const active = await start(f, id, role, 'lead-recorded');
    const info = (await f.ok('task-output', active)).result;
    assert.match(info.root, /^_work\/team\/[0-9a-f]+\/[0-9a-f]+$/);
    assert.ok((await stat(join(f.project, info.root, 'logs'))).isDirectory());
    roots.add(info.root);
    assert.equal((await f.raw('task-output', { ...active, claimToken: secret() })).reply.ok, false);
    const amend = { taskId: id, taskRevision: active.taskRevision, expectedInputRevision: 1,
      reason: 'Switch to an exclusive allocation', patch: { sharedCheckoutWrites: false } };
    assert.equal((await f.raw('amend', amend)).reply.error.code, 'RECOVERY_REQUIRED');
    await f.ok('release', { taskId: id, taskRevision: active.taskRevision,
      writesStopped: true, processStopped: true });
    assert.equal((await f.raw('task-output', active)).reply.ok, false);
    const updated = (await f.ok('amend', { ...amend, taskRevision: active.taskRevision + 1 })).result.task;
    assert.equal(updated.sharedCheckoutWrites, false);
    assert.equal(updated.approvalRevision, 0);
  }
  assert.equal(roots.size, 2);
});
