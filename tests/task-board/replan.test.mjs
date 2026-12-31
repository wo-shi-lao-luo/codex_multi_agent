import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { execFileSync, spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { canonical } from '../../packages/task-board/src/domain/identity.mjs';
import { openBoard } from '../../packages/task-board/src/storage/index.mjs';
import { checkpointConflict } from '../../packages/task-board/src/coordination/resources.mjs';
import { fixture, secret } from './helpers.mjs';

function part(id, path) {
  return { id, title: id, outcome: 'Contribute ' + id, eligibleRoles: ['backend'],
    scope: { read: [], write: [path] }, sourceRefs: ['design'], acceptanceRefs: ['checks'] };
}

// Start from an actual pre-upgrade grant with an uncommitted integration file.
async function running(t, options) {
  const f = await fixture(t, options);
  await f.worker('original');
  await f.task('product', 'src', [], 'backend', options?.resources);
  await f.grant('original', 'product');
  const claimToken = secret();
  const old = { taskId: 'product', actorId: 'original', workerToken: f.workers.original,
    taskRevision: 2, operationId: 'original-claim', claimToken };
  const { assignment } = (await f.ok('claim', old)).result;
  const file = join(f.project, 'src/main.js');
  await writeFile(file, 'uncommitted');
  const plan = { taskId: 'product', taskRevision: 3, assignmentId: assignment.id,
    remaining: { scope: { read: [], write: ['src/main.js'] }, resources: [] },
    checkpoint: { revision: 'fixture-v1', evidenceRefs: ['reviewed diff'], protectedPaths: ['src/main.js'] },
    children: [part('catalog', 'src/catalog'), part('search', 'src/search')] };
  async function applyInput() {
    const preview = (await f.ok('replan-preview', plan)).result;
    return { ...plan, expectedRevision: preview.revision, previewHash: preview.previewHash,
      contractApproved: true, writesStopped: true, processStopped: true, reason: 'split independent work' };
  }
  return { f, plan, old, file, applyInput };
}

// The same immutable request can be recovered once, but its receipt never grants execution.
test('split an active writer, preserve local work and gate the original outcome', async t => {
  const { f, plan, file, old, applyInput } = await running(t);
  const before = await f.ok('inspect');
  const input = { ...await applyInput(), operationId: 'split' };
  assert.deepEqual(await f.ok('inspect'), before);
  const first = await f.ok('replan-apply', input);
  assert.deepEqual(await f.ok('replan-apply', input), first);
  assert.equal(await readFile(file, 'utf8'), 'uncommitted');
  const view = (await f.ok('inspect')).result;
  assert.equal(view.assignments.filter(x => x.active).length, 0);
  assert.equal(view.reservations.filter(x => x.active).length, 0);
  assert.equal(view.grants.some(x => !x.revoked), false);
  assert.deepEqual(view.dependencies.map(x => x.dependsOnTaskId).sort(), ['catalog', 'search']);
  assert.ok(view.dependencies.every(x => x.gate === 'accepted-result'));
  const parent = view.tasks.find(x => x.id === 'product');
  assert.equal(parent.outcome, 'Verified output');
  assert.equal(parent.readiness, 'blocked');
  const canceled = await f.raw('cancel', { taskId: 'catalog', taskRevision: 2, reason: 'drop' });
  assert.equal(canceled.reply.error?.code, 'DEPENDENCY_BLOCKED');
  assert.equal(view.tasks.filter(x => x.dispatchRequired && x.state === 'open').length, 2);
  assert.notEqual((await f.raw('claim', old)).code, 0);
  assert.notEqual((await f.raw('replan-preview', plan)).code, 0);
  const slots = [{ role: 'backend' }, { role: 'backend' }];
  const scheduled = (await f.ok('dispatch-plan', { slots })).result;
  assert.equal(scheduled.selected.length, 1, 'one checkout still has one writer');
  await f.task('intruder', 'src/main.js');
  const conflict = await f.ok('schedule', { slots, taskIds: ['intruder'] });
  assert.equal(conflict.result.selected.length, 0, 'preserved work must stay protected during integration');
});

// A late writer, changed proposal, stale board or different actor must leave the owner in place.
test('refuse uncertainty, stale proposals and unauthorized previews', async t => {
  const { f, plan, old, applyInput } = await running(t);
  const input = await applyInput();
  const before = await f.ok('inspect');
  for (const patch of [{ processStopped: false }, { writesStopped: false }, { contractApproved: false },
    { expectedRevision: input.expectedRevision - 1 }, { children: [part('alt', 'src/alt')] }]) {
    assert.notEqual((await f.raw('replan-apply', { ...input, ...patch })).code, 0);
  }
  assert.notEqual((await f.raw('replan-preview', { ...plan, actorId: old.actorId,
    workerToken: old.workerToken })).code, 0);
  assert.deepEqual(await f.ok('inspect'), before);
  await f.task('another', 'tests/other');
  const newer = await f.ok('inspect');
  assert.equal((await f.raw('replan-apply', input)).reply.error.code, 'CONFLICT');
  assert.deepEqual(await f.ok('inspect'), newer);
});

// A split must account for a shared runtime explicitly, without losing its exclusive mode.
test('preserve named resources and disclose serialization before approval', async t => {
  const build = { kind: 'resource', key: 'build-cache', mode: 'exclusive' };
  const { f, plan } = await running(t, { resources: [build] });
  const before = await f.ok('inspect');
  for (const resources of [[], [{ ...build, mode: 'shared' }]]) {
    const remaining = { ...plan.remaining, resources };
    const rejected = await f.raw('replan-preview', { ...plan, remaining });
    assert.equal(rejected.reply.error?.code, 'SCOPE_CONFLICT');
  }
  const children = plan.children.map(child => ({ ...child, resources: [build] }));
  const weakened = children.map(child => ({ ...child, resources: [{ ...build, mode: 'shared' }] }));
  const mixed = await f.raw('replan-preview', { ...plan, children: weakened,
    remaining: { ...plan.remaining, resources: [build] } });
  assert.equal(mixed.reply.error?.code, 'SCOPE_CONFLICT');
  const preview = (await f.ok('replan-preview', { ...plan, children })).result;
  assert.deepEqual(preview.children[1].serializeWith, ['catalog']);
  assert.deepEqual(preview.children[0].resources, [build]);
  assert.deepEqual(await f.ok('inspect'), before);
});

// Even with a recomputed digest, a late partition error rolls back the prepared children and amendment.
test('apply checks the partition again under the board lock', async t => {
  const { f, plan, applyInput } = await running(t);
  const input = await applyInput();
  const before = await f.ok('inspect');
  const children = [part('invalid-target', 'outside')];
  const previewHash = createHash('sha256').update(canonical({
    ...plan, children, generation: f.generation, revision: input.expectedRevision,
  })).digest('hex');
  const rejected = await f.raw('replan-apply', { ...input, children, previewHash });
  assert.equal(rejected.reply.error.code, 'SCOPE_CONFLICT');
  assert.deepEqual(await f.ok('inspect'), before);
  assert.equal((await f.ok('replan-apply', input)).result.applied, true);
});

// Kill a disposable process after writes but before SQLite commit. The same request can then finish once.
test('an interrupted split leaves the original writer and no half-created children', async t => {
  const { f, file, applyInput } = await running(t);
  const before = await f.ok('inspect');
  const request = { ...await applyInput(), operationId: 'abrupt-stop', generation: f.generation,
    actorId: 'lead', leadToken: f.leadToken };
  const storage = new URL('../../packages/task-board/src/storage/index.mjs', import.meta.url).href;
  const service = new URL('../../packages/task-board/src/coordination/service.mjs', import.meta.url).href;
  const child = spawnSync(process.execPath, ['--input-type=module', '-e', `
    import { readFileSync } from 'node:fs';
    import { openBoard } from '${storage}';
    import { mutate, hash } from '${service}';
    const { projectRoot, boardPath, request } = JSON.parse(readFileSync(0, 'utf8'));
    const board = openBoard({ projectRoot, boardPath, testHooks: { beforeCommit: () => process.exit(77) } });
    const operation = 'replan-apply';
    board.transactOperation({ operation, request, requestHash: hash('isolated-crash') },
      tx => mutate(tx, operation, request));
  `], { input: JSON.stringify({ projectRoot: f.project, boardPath: f.board, request }), timeout: 10000 });
  assert.equal(child.status, 77, child.stderr?.toString());
  assert.deepEqual(await f.ok('inspect'), before);
  assert.equal(await readFile(file, 'utf8'), 'uncommitted');
  assert.equal((await f.ok('replan-apply', request)).result.applied, true);
});

// Handoffs must neither expand the original contract nor acquire the protected dirty paths.
test('reject overlaps, unowned edits, self-dependency and duplicate identities', async t => {
  const { f, plan } = await running(t);
  const before = await f.ok('inspect');
  for (const children of [[part('a', 'src/q'), part('b', 'src/q/sub')],
    [part('a', 'outside')], [part('a', 'src/main.js')], [part('a', 'src/a'), part('a', 'src/b')],
    [{ ...part('a', 'src/a'), dependencies: [{ taskId: 'product', gate: 'accepted-result' }] }]]) {
    const rejected = await f.raw('replan-preview', { ...plan, children });
    assert.equal(rejected.code, 2);
    assert.ok(['SCOPE_CONFLICT', 'CONFLICT'].includes(rejected.reply.error.code));
  }
  assert.deepEqual(await f.ok('inspect'), before);
});

// A manual decision must stay attached to the original freeze, even if the owner still holds files.
test('the submitted result cannot be silently split', async t => {
  const { f, plan, old } = await running(t);
  await f.ok('submit', { ...old, operationId: 'submit', assignmentId: plan.assignmentId,
    taskRevision: 3, evidenceRefs: ['scope'], inputRevision: 'v1', writesStopped: true, processStopped: true });
  const before = await f.ok('inspect');
  const response = await f.raw('replan-preview', { ...plan, taskRevision: 4 });
  assert.equal(response.reply.error.code, 'CONFLICT');
  assert.deepEqual(await f.ok('inspect'), before);
});

// After independent checkouts are pinned, two real assignments can overlap. Integration waits
// for both accepted results, then resumes with the same original goal and fresh approval.
test('split across two Git worktrees and recover the integration gate', async t => {
  let expectedHead;
  const { f, plan, file, applyInput } = await running(t, { async prepareProject(project) {
    const git = (...args) => execFileSync('git', ['-C', project, ...args], { encoding: 'utf8',
      stdio: 'pipe', env: { ...process.env, GIT_CONFIG_NOSYSTEM: '1' } }).trim();
    git('init');
    await writeFile(join(project, '.gitignore'), '_work/\n');
    await writeFile(join(project, 'src', 'baseline'), 'fixture');
    git('add', 'src/baseline', '.gitignore');
    git('-c', 'user.name=Fixture', '-c', 'user.email=fixture@example.invalid',
      '-c', 'core.hooksPath=/dev/null', 'commit', '-m', 'Fixture');
    expectedHead = git('rev-parse', 'HEAD');
    for (const name of ['catalog', 'search']) git('worktree', 'add', '--detach', '_work/' + name);
  } });
  for (const child of plan.children) {
    child.workspaceId = child.id;
    await f.ok('workspace-register', { workspace: { id: child.id, root: join(f.project, '_work', child.id) } });
  }
  // Query the registered nested checkout from the main root, including the directory above it.
  const board = openBoard({ projectRoot: f.project, boardPath: f.board, readOnly: true });
  try {
    board.read(tx => {
      const protectedOwner = { id: 'retained', workspaceId: 'catalog',
        replan: { protectedPaths: ['src/main.js'] } };
      const probe = path => checkpointConflict(tx, protectedOwner, { id: 'outside',
        workspaceId: 'main', scope: { read: [], write: [path] } });
      assert.equal(probe('_work/catalog/src/main.js'), true);
      assert.equal(probe('_work/catalog'), true);
      assert.equal(probe('_work/catalog/src/main.js.map'), false);
    });
  } finally { board.close(); }
  const request = await applyInput();
  await f.ok('replan-apply', request);
  const slots = [{ role: 'backend' }, { role: 'backend' }];
  const evidenceRefs = ['fixture/host'];
  const active = [];
  for (const n of [2, 1]) {
    const { result: batch } = await f.ok('dispatch-plan', { slots });
    assert.equal(batch.selected.length, n);
    const { id, role, slot } = batch.selected[0];
    const invite = { taskId: id, role, attemptId: 'start-' + id, evidenceRefs };
    const check = { workspaceId: id, expectedHead, expectedBranch: null,
      required: [{ path: 'src/baseline', kind: 'file' }] };
    await f.ok('dispatch-next', { ...invite, expectedRevision: batch.revision, slot, slots,
      workspaceChecks: [check] });
    const claimToken = secret();
    const worker = { id: 'writer-' + id, role, hostId: 'test-host', mode: 'lead-recorded',
      capabilities: ['write'], principal: { hostId: 'test-host', agentId: id, evidenceRefs } };
    const { result } = await f.ok('dispatch-bind', { ...invite, worker, workerId: worker.id,
      hostId: worker.hostId, claimToken, taskRevision: 2, approvalRevision: 2, status: 'known',
      capacityObservation: { available: true, evidenceRefs } });
    active.push({ taskId: id, workerId: worker.id, claimToken, assignmentId: result.assignment.id });
  }
  assert.equal((await f.ok('inspect')).result.assignments.filter(a => a.active).length, 2);
  const parent = (await f.ok('show', { taskId: 'product' })).result.task;
  const resume = { taskId: parent.id, taskRevision: parent.taskRevision, reason: 'integrate',
    expectedInputRevision: parent.inputRevision, decision: 'confirm',
    sourceObservation: { available: true, revision: 'fixture-v1', evidenceRefs } };
  for (const binding of active) {
    assert.equal((await f.raw('reconcile', resume)).reply.error.code, 'DEPENDENCY_BLOCKED');
    await writeFile(join(f.project, '_work', binding.taskId, 'src', binding.taskId), 'output');
    await f.ok('lead-record-report', { ...binding, reportedByWorkerId: binding.workerId,
      action: 'submit', taskRevision: 3,
      evidenceRefs, inputRevision: expectedHead, reportEvidenceRefs: evidenceRefs,
      writesStopped: true, processStopped: true });
    await f.ok('accept', { taskId: binding.taskId, taskRevision: 4, gatesSatisfied: true, evidenceRefs });
    await f.ok('release', { taskId: binding.taskId, taskRevision: 5, writesStopped: true, processStopped: true });
  }
  const integrate = { ...resume, decision: 'amend', patch: { scope: { read: [], write: ['src/catalog'] } } };
  assert.equal((await f.raw('reconcile', integrate)).reply.error.code, 'RECOVERY_REQUIRED');
  integrate.patch.scope.write.push('src/main.js', 'src/search');
  const refreshed = await f.ok('reconcile', integrate);
  assert.deepEqual(refreshed.result.task.scope.write, integrate.patch.scope.write);
  await f.ok('approve', { taskId: parent.id, taskRevision: refreshed.result.task.taskRevision });
  const result = (await f.ok('dispatch-plan', { slots })).result;
  assert.deepEqual(result.selected.map(s => s.id), ['product']);
  assert.equal(await readFile(file, 'utf8'), 'uncommitted');
});
