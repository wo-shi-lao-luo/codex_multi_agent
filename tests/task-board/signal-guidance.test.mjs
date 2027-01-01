/** Verify dispatch and Observer guidance against isolated Board and Observer stores. */
import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import test from 'node:test';
import { hash } from '../../packages/task-board/src/coordination/service.mjs';
import { sessionLocation } from '../../packages/task-board/src/domain/session.mjs';
import { createObserver } from '../../packages/task-board/src/observer/controller.mjs';
import { openStore } from '../../packages/task-board/src/observer/store.mjs';
import { initializeBoard, openBoard } from '../../packages/task-board/src/storage/index.mjs';
import { fixture, invoke, secret } from './helpers.mjs';

// Reject numeric capacity without consuming the invitation or requiring a second host spawn.
test('CLI accepts a corrected capacity observation for the original dispatch without recording rejects', async t => {
  const f = await fixture(t);
  const role = 'backend';
  const taskId = 'capacity';
  const workerId = 'worker';
  const hostId = 'fixture-worker';
  const attemptId = 'capacity-attempt';
  const evidenceRefs = ['fixture/capacity'];
  await f.task(taskId);
  await f.ok('register', { worker: {
    id: workerId, hostId, role, mode: 'direct', capabilities: ['write'], workerToken: secret(),
    principal: { hostId, agentId: workerId, evidenceRefs },
  } });
  const slots = [{ role }];
  const { revision } = (await f.ok('schedule', { slots })).result;
  await f.ok('dispatch-next', { attemptId, taskId, role, slots, slot: 0,
    expectedRevision: revision, evidenceRefs });
  const before = await f.ok('inspect');
  const request = { attemptId, taskId, workerId, hostId, role, status: 'known',
    operationId: 'record-original', evidenceRefs };

  for (const available of [1, 'true', undefined, false, null]) {
    const { reply } = await f.raw('record-dispatch', {
      ...request, capacityObservation: { available, evidenceRefs },
    });
    assert.equal(reply.error.code, 'INVALID_INPUT');
    const details = reply.error.details;
    assert.equal(details.field, 'capacityObservation.available');
    const invalidType = available !== false && available !== null;
    assert.equal(details.expected, invalidType ? 'boolean|null' : 'true');
    assert.equal(details.retryable, invalidType);
    assert.match(details.nextStep, /attemptId/);
    assert.equal(JSON.stringify(reply).includes(f.leadToken), false);
  }

  assert.deepEqual(await f.ok('inspect'), before);
  const recorded = await f.ok('record-dispatch', {
    ...request, capacityObservation: { available: true, evidenceRefs },
  });
  assert.equal(recorded.result.attempt.attemptId, attemptId);
  assert.equal(recorded.result.attempt.status, 'known');
  assert.equal(recorded.boardRevision, before.boardRevision + 1);
  const after = (await f.ok('inspect')).result;
  assert.deepEqual(after.assignments, []);
});

// A retained task uses Board progress only. An unresolved identity must stay unresolved.
test('Observer reports a verified Board no-op and keeps unavailable bindings distinct', async t => {
  const { project: projectRoot } = await fixture(t);
  const home = path.join(projectRoot, 'observer-home');
  const config = path.join(projectRoot, 'observer.json');
  await mkdir(home);
  await writeFile(config, JSON.stringify({ schema: 1, enabled: true, presentation: 'off', home }));
  const observer = createObserver(config, projectRoot);
  const profile = {
    hostId: 'fixture', projectId: 'project', mainSessionId: 'signal-session',
    projectName: 'Project', sessionName: 'Signal',
  };
  const sessionId = profile.mainSessionId;
  const binding = { projectRoot, ...sessionLocation(profile) };
  const leadToken = secret();
  const board = initializeBoard({ ...binding, sessionProfile: profile, leadId: 'lead',
    leadTokenHash: hash(leadToken) });
  const { generation } = board.metadata();
  board.close();
  const taskId = 'retained';
  const added = await invoke(projectRoot, binding.boardPath, 'add', {
    generation, actorId: 'lead', leadToken, operationId: 'retained-task',
    task: { id: taskId, title: 'Retained', outcome: 'Verify', sourceRefs: ['fixture/spec'],
      acceptanceRefs: ['fixture/check'], eligibleRoles: ['backend'],
      scope: { read: [], write: [] }, resources: [], dependencies: [] },
  }, { sessionKey: binding.sessionKey });
  assert.equal(added.reply.ok, true, JSON.stringify(added.reply));

  const input = { ...profile, projectRoot, sessionId, taskId, title: 'Retained',
    execution: true, child: false, coordinated: true, existing: true };
  const report = { projectRoot, sessionId, taskId, title: 'Shadow', status: 'done' };
  try {
    const view = await observer.call('ensure_view', input, sessionId);
    assert.equal(view.execution, 'legacy');
    assert.equal(view.reason, undefined);
    assert.equal(view.authority, 'task-board');
    assert.equal(view.actionRequired, false);
    assert.match(view.nextStep, /Skip report_task/);
    const receipt = await observer.call('report_task', report, sessionId);
    assert.deepEqual(receipt, {
      changed: false,
      reason: 'LEGACY_AUTHORITY',
      authority: 'task-board',
      actionRequired: false,
      retryable: false,
      nextStep: 'Use the bound Task Board for task progress and verification.',
    });
    await assert.rejects(observer.call('report_task', report, 'wrong-session'), /Wrong session/);

    // A readable Board is insufficient when the explicitly retained task is absent.
    const absent = await observer.call('ensure_view', { ...input, taskId: 'absent' }, sessionId);
    assert.equal(absent.authority, 'unresolved');
    assert.equal(absent.actionRequired, true);
    assert.match(absent.nextStep, /session-path/);
    assert.equal(absent.reason, 'RECONCILE_EXISTING_BINDING');
    await observer.call('ensure_view', input, sessionId);
    await assert.rejects(observer.call('report_task', { ...report, taskId: 'absent' }, sessionId),
      /Reconcile legacy binding/);
    const unresolved = await observer.call('ensure_view', { ...input, hostId: undefined }, sessionId);
    assert.equal(unresolved.reason, 'RECONCILE_EXISTING_BINDING');
    await assert.rejects(observer.call('report_task', report, sessionId), /Reconcile legacy binding/);
  } finally {
    observer.close();
  }
  const retained = openBoard({ ...binding, readOnly: true });
  try {
    assert.equal(retained.metadata().boardRevision, added.reply.boardRevision);
  } finally {
    retained.close();
  }
  const observed = openStore(home);
  try {
    assert.deepEqual(observed.snapshot(input).tasks, []);
  } finally {
    observed.close();
  }
});
