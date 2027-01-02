/** Exercise the scheduling boundary through the real CLI, including storage rollback. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { fixture, secret } from './helpers.mjs';

const goalId = 'checkout';
const role = 'team-tester';
const evidenceRefs = ['test/host'];
const slots = [{ role }, { role }];
function pkg(id, kind = 'development', extra = {}) {
  return { kind, interruptible: true, task: { id, title: id, outcome: id, eligibleRoles: [role],
    sourceRefs: ['fixture/work'], acceptanceRefs: ['fixture/tests'],
    scope: { read: [], write: [] }, ...extra } };
}
const start = (f, packages, options) => f.ok('orchestrate-start', {
  goalId, packages, contractApproved: true, slots, ...options,
});
const next = (expectedRevision, options) => ({ goalId, expectedRevision, slots, evidenceRefs, ...options });
const lead = f => f.ok('register', { worker: { id: 'lead', role: 'lead', mode: 'lead-inline',
  capabilities: ['read', 'write'] } });

// Lead should integrate while two distinct same-role workers run; no replay may relaunch them.
test('one fresh cycle assigns Lead and records compatible native intents exactly once', async t => {
  const f = await fixture(t);
  await lead(f);
  const options = { leadAvailable: true, leadClaimToken: secret() };
  const p = await start(f, [pkg('a'), pkg('b'), pkg('merge', 'integration',
    { eligibleRoles: ['lead'], allowLeadInline: true })], options);
  assert.equal(p.result.selected.length, 3);
  assert.equal(p.result.revision, p.boardRevision);
  const attempt = next(p.boardRevision, { ...options, operationId: 'one-batch' });
  const batch = await f.ok('orchestrate-next', attempt);
  assert.equal(batch.result.local.taskId, 'merge');
  assert.equal(batch.result.actions.length, 2);
  assert.equal(new Set(batch.result.actions.map(a => a.attemptId)).size, 2);
  assert.equal((await f.raw('orchestrate-next', attempt)).reply.error.code, 'CONFLICT');
  assert.equal((await f.raw('orchestrate-next', next(p.boardRevision))).reply.error.code, 'CONFLICT');
  const status = await f.ok('orchestrate-status', { goalId, slots, leadAvailable: true });
  assert.equal(status.result.leadAvailable, false);
  assert.deepEqual(status.result.assigned, [{ taskId: 'merge', workerId: 'lead', active: true }]);
  assert.equal(status.result.pending.length, 2);
  assert.equal(status.result.selected.length, 0);
});

// A single interruptible follow-up should not leave Lead idle while delegating one small job.
test('Lead fills in without using a worker seat, even if a specialist is available', async t => {
  const f = await fixture(t);
  await lead(f);
  const p = await start(f, [pkg('short', 'development', { allowLeadInline: true })],
    { serialReason: 'single remaining input', recheckAt: 'delivery', leadAvailable: true });
  assert.equal(p.result.selected[0].action, 'lead');
  const claimToken = secret();
  const forced = await f.raw('sync-task', { action: 'assign', workerId: 'lead',
    taskId: 'short', taskRevision: 2, approvalRevision: 2, claimToken });
  assert.equal(forced.reply.error.code, 'CONFLICT');
  const batch = await f.ok('orchestrate-next', next(p.boardRevision, {
    leadAvailable: true, leadClaimToken: claimToken }));
  assert.deepEqual(batch.result.actions, []);
  const result = await f.ok('orchestrate-result', { goalId, release: true, report: {
    ...batch.result.local, workerId: 'lead', claimToken, action: 'submit',
    inputRevision: 'short-1', evidenceRefs, writesStopped: true, processStopped: true } });
  assert.deepEqual(result.result.submitted, ['short']);
  assert.equal(result.result.closed, false);
  assert.deepEqual(result.result.reconcile, []);
  const accepted = await f.ok('accept', { taskId: 'short', taskRevision: result.result.receipt.taskRevision,
    gatesSatisfied: true, evidenceRefs, checkResults: [] });
  assert.equal((await f.ok('orchestrate-status', { goalId })).result.closed, true);
  await f.ok('amend', { taskId: 'short', taskRevision: accepted.result.task.taskRevision,
    expectedInputRevision: 1, patch: { outcome: 'new contract' }, reason: 'change', evidenceRefs });
  const invalid = await f.ok('orchestrate-status', { goalId });
  assert.equal(invalid.result.closed, false);
  assert.deepEqual(invalid.result.reconcile, ['short']);
});

// WIP must not block verification, and accidentally provisioning the external runtime must roll back.
test('bounded WIP, independent checks, wrong provider, isolated goals and rollback', async t => {
  const f = await fixture(t);
  const p = await start(f, [pkg('a'), pkg('b'), pkg('test', 'verification')], {
    slots: [...slots, { role }], wipLimit: 1 });
  assert.deepEqual(p.result.selected.map(x => x.id), ['test', 'a']);
  assert.equal(p.result.deferred[0].reason, 'wip-limit');
  const external = await f.raw('orchestrate-next', next(p.boardRevision, { provider: 'external' }));
  assert.equal(external.reply.error.code, 'INVALID_INPUT');
  const batch = await f.ok('orchestrate-next', next(p.boardRevision));
  assert.equal(batch.result.actions.length, 2);
  const status = await f.ok('orchestrate-status', { goalId, slots });
  assert.equal(status.result.selected.length, 0);
  assert.equal(status.result.inProgress, 1);
  const bad = await f.raw('orchestrate-start', { goalId, contractApproved: true,
    packages: [pkg('late'), pkg('check', 'verification', { allowLeadInline: true })] });
  assert.equal(bad.reply.error.code, 'INVALID_INPUT');
  assert.equal((await f.raw('show', { taskId: 'late' })).reply.error.code, 'NOT_FOUND');
});

// A bound worker's stopped submission must not grant acceptance or unblock an accepted-result consumer.
test('bind, submit and release retain dependency gates until an explicit acceptance', async t => {
  const f = await fixture(t);
  const p = await start(f, [pkg('a'), pkg('b', 'development', {
    dependencies: [{ taskId: 'a', gate: 'accepted-result' }] })]);
  const batch = await f.ok('orchestrate-next', next(p.boardRevision));
  assert.equal(batch.result.actions.length, 1);
  const { taskId, taskRevision, approvalRevision, attemptId } = batch.result.actions[0];
  const workerId = 'worker';
  const hostId = 'test';
  const claimToken = secret();
  const bind = { goalId, taskId, taskRevision, approvalRevision, attemptId,
    role, workerId, hostId, status: 'known', claimToken, evidenceRefs,
    capacityObservation: { available: true, evidenceRefs },
    worker: { id: workerId, hostId, role, mode: 'lead-proxy', capabilities: ['read'],
      workerToken: secret(), principal: { hostId, agentId: 'child-a', evidenceRefs } } };
  assert.equal((await f.raw('orchestrate-bind', { ...bind, goalId: 'other' })).reply.error.code, 'CONFLICT');
  const bound = await f.ok('orchestrate-bind', bind);
  const report = { taskId, taskRevision: bound.result.task.taskRevision,
    assignmentId: bound.result.assignment.id, action: 'submit', workerId, claimToken,
    writesStopped: true, processStopped: true, evidenceRefs, inputRevision: 'A1' };
  const result = await f.ok('orchestrate-result', { goalId, slots, report, release: true });
  assert.deepEqual(result.result.selected, []);
  await f.ok('accept', { taskId, taskRevision: result.result.receipt.taskRevision,
    gatesSatisfied: true, evidenceRefs, checkResults: [] });
  const fresh = await f.ok('orchestrate-status', { goalId, slots });
  assert.deepEqual(fresh.result.selected.map(x => x.id), ['b']);
});

const mainWriter = (id, path, extra = {}) => pkg(id, 'development', {
  eligibleRoles: ['backend'], scope: { read: [], write: [path] }, ...extra });
const inline = { leadAvailable: true, leadClaimToken: secret(), slots: [{ role: 'backend' }] };
const serial = { ...inline, serialReason: 'one remaining task', recheckAt: 'after split' };

// No implicit sharing with a legacy writer, even after a local claim with no host invitation.
test('local claims honor workspace preflight and protect unshared legacy checkouts', async t => {
  const f = await fixture(t);
  await lead(f);
  await f.worker('old');
  await f.task('legacy');
  await f.grant('old', 'legacy');
  const p = await start(f, [mainWriter('root', 'src/main.js', { allowLeadInline: true })], serial);
  const wrong = [{ workspaceId: 'main', expectedHead: 'a'.repeat(40), expectedBranch: 'wrong',
    required: [{ path: 'missing', kind: 'directory' }] }];
  const bad = await f.raw('orchestrate-next', next(p.boardRevision, {
    ...inline, workspaceChecks: { root: wrong } }));
  assert.equal(bad.reply.error.code, 'CONFLICT');
  const batch = await f.ok('orchestrate-next', next(p.boardRevision, inline));
  assert.equal(batch.result.local.taskId, 'root');
  assert.equal((await f.claim('old', 'legacy')).reply.error.code, 'SCOPE_CONFLICT');
});

// A held slot may not be bypassed by transfer, a legacy dispatch or a change of checker.
test('old operations cannot bypass WIP or turn a verification package into local work', async t => {
  const f = await fixture(t);
  await lead(f);
  const p = await start(f, [pkg('a'), pkg('b', 'development', { allowLeadInline: true }),
    pkg('check', 'verification')], { wipLimit: 1 });
  const amended = await f.raw('amend', { taskId: 'check', taskRevision: 2, expectedInputRevision: 1,
    patch: { allowLeadInline: true }, reason: 'local shortcut', evidenceRefs });
  assert.equal(amended.reply.error.code, 'INVALID_INPUT');
  await f.ok('orchestrate-next', next(p.boardRevision));
  await f.grant('lead', 'b');
  const bad = await f.raw('transfer', { taskId: 'b', taskRevision: 2, newWorkerId: 'lead',
    expectedApprovalRevision: 2, claimToken: secret(), writesStopped: true, processStopped: true,
    handoffRefs: evidenceRefs, reason: 'attempt to bypass selection' });
  assert.equal(bad.reply.error.code, 'CONFLICT');
  const old = await f.ok('schedule', { slots, taskIds: ['b'] });
  assert.equal(old.result.blocked[0].reason, 'MANAGED_GOAL');
});

// Split a running package into two non-overlapping writers under its original goal.
test('split descendants inherit the goal, avoid path collisions and honor shared checkout consent', async t => {
  const f = await fixture(t);
  await lead(f);
  const p = await start(f, [mainWriter('root', 'src', { allowLeadInline: true })], serial);
  const { local } = (await f.ok('orchestrate-next', next(p.boardRevision, inline))).result;
  const split = { ...local, remaining: { scope: { read: [], write: ['src/main.js'] }, resources: [] },
    checkpoint: { revision: 'split-1', evidenceRefs, protectedPaths: ['src/main.js'] },
    children: ['one', 'two'].map(id => mainWriter(id, 'src/' + id + '.js',
      { sharedCheckoutWrites: true }).task) };
  const { previewHash, revision } = (await f.ok('replan-preview', split)).result;
  await f.ok('replan-apply', { ...split, expectedRevision: revision, previewHash, contractApproved: true,
    writesStopped: true, processStopped: true, reason: 'split after checkpoint' });
  const seats = [{ role: 'backend' }, { role: 'backend' }, { role: 'backend' }];
  const plan = await start(f, [mainWriter('zzz', 'src/one.js', { sharedCheckoutWrites: true })],
    { slots: seats });
  assert.deepEqual(plan.result.selected.map(x => x.id), ['one', 'two']);
  assert.equal(plan.result.deferred.find(x => x.id === 'zzz').reason, 'batch-conflict');
  const wave = await f.ok('orchestrate-next', next(plan.boardRevision, { slots: seats }));
  assert.equal(wave.result.actions.length, 2);
  const after = await f.ok('orchestrate-status', { goalId, slots: seats });
  assert.equal(after.result.selected.length, 0);
});

// A released, frozen producer must not block a prerequisite of its own independent test.
test('drain only verification prerequisites when submitted work consumes the WIP budget', async t => {
  const f = await fixture(t);
  await lead(f);
  const a = pkg('a', 'development', { eligibleRoles: ['lead'], allowLeadInline: true,
    acceptancePolicy: { requiredChecks: [{ id: 'test', kind: 'independent-test' }] } });
  const check = pkg('verify', 'verification', {
    verification: { kind: 'independent-test', subjectTaskId: 'a' },
    dependencies: [{ taskId: 'a', gate: 'frozen-submission' }, { taskId: 'b', gate: 'accepted-result' }] });
  const plan = await start(f, [a, pkg('b'), pkg('other'), check], { wipLimit: 1, leadAvailable: true });
  const claimToken = secret();
  const { local } = (await f.ok('orchestrate-next', next(plan.boardRevision,
    { leadAvailable: true, leadClaimToken: claimToken }))).result;
  assert.equal(local.taskId, 'a');
  const status = await f.ok('orchestrate-result', { goalId, slots, release: true, report: {
    ...local, workerId: 'lead', claimToken, action: 'submit', inputRevision: 'freeze',
    evidenceRefs, writesStopped: true, processStopped: true } });
  assert.deepEqual(status.result.selected.map(row => row.id), ['b']);
  assert.equal(status.result.selected[0].reason, 'verification-prerequisite');
  assert.equal(status.result.deferred.find(row => row.id === 'other').reason, 'wip-limit');
});
