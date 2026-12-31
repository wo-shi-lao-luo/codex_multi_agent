// Workspace authority is derived from real disposable Git checkouts through the public CLI.
import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync, spawn } from 'node:child_process';
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { resolve, join } from 'node:path';
import { invoke, secret, cli } from './helpers.mjs';

// Construct actual same-repository worktrees before Board initialization, with local-only Git state.
async function worktrees(t) {
  const parent = resolve('_work/task-board/test-fixtures');
  await mkdir(parent, { recursive: true });
  const root = await mkdtemp(join(parent, 'execution-workspaces-'));
  t.after(() => rm(root, { recursive: true, force: true }));
  const project = join(root, 'main');
  const checkout = join(root, 'checkout');
  await mkdir(project);
  const git = args => execFileSync('git', ['-C', project, ...args],
    { stdio: 'pipe', env: { ...process.env, GIT_CONFIG_NOSYSTEM: '1' } });
  git(['init']);
  await writeFile(join(project, 'tracked.txt'), 'disposable fixture\n');
  git(['add', 'tracked.txt']);
  git(['-c', 'user.name=Fixture', '-c', 'user.email=fixture@example.invalid',
    '-c', 'core.hooksPath=NUL', 'commit', '-m', 'Fixture initial content']);
  git(['worktree', 'add', '--detach', checkout]);
  const board = join(project, '_work', 'board');
  const leadToken = secret();
  let generation;
  let sequence = 0;
  const raw = (operation, payload = {}, options = {}) => invoke(project, board, operation,
    { operationId: `workspace-${++sequence}`, actorId: 'lead', leadToken, generation, ...payload }, options);
  const ok = async (operation, payload) => {
    const result = await raw(operation, payload);
    assert.equal(result.code, 0, `${operation}: ${JSON.stringify(result.reply)}`);
    return result.reply;
  };
  generation = (await ok('initialize')).generation;
  // Only the subprocess cwd supplies execution context; JSON cannot substitute for this value.
  const at = (cwd, operation, payload = {}) => new Promise((done, reject) => {
    const child = spawn(process.execPath, [cli, operation, '--project-root', project,
      '--board-path', board, '--stdin'], { cwd, stdio: ['pipe', 'pipe', 'pipe'] });
    let stdout = '';
    let stderr = '';
    const timer = setTimeout(() => { child.kill(); reject(new Error('CLI timeout')); }, 10000);
    child.stdout.on('data', chunk => { stdout += chunk; });
    child.stderr.on('data', chunk => { stderr += chunk; });
    child.on('error', reject);
    child.on('close', code => {
      clearTimeout(timer);
      try { done({ code, reply: JSON.parse(stdout), stderr }); } catch (error) { reject(error); }
    });
    child.stdin.end(JSON.stringify({ operationId: `workspace-${++sequence}`,
      actorId: 'lead', leadToken, generation, ...payload }));
  });
  return { root, project, checkout, raw, ok, at };
}

// WORKSPACE: a linked checkout from the same repository can be registered and inspected.
// Expected: persisted server-derived identity and revision distinguish it from default main.
test('EXECUTION.workspace.registerRealLinkedCheckout', async t => {
  const f = await worktrees(t);
  await f.ok('workspace-register', { workspace: { id: 'implementation', root: f.checkout } });
  const result = (await f.ok('workspaces')).result;
  const records = Array.isArray(result) ? result : result.workspaces;
  const main = records.find(item => item.id === 'main');
  const linked = records.find(item => item.id === 'implementation');
  assert.ok(main);
  assert.ok(linked);
  assert.equal(linked.revision, 1);
  assert.equal(linked.status, 'active');
  assert.deepEqual(linked.repositoryIdentity, main.repositoryIdentity);
  assert.notDeepEqual(linked.checkoutIdentity, main.checkoutIdentity);
});

// WORKSPACE: an unrelated directory cannot obtain same-repository checkout authority.
// Expected: rejection leaves registry and Board revision unchanged.
test('EXECUTION.workspace.outsideDirectoryRejectedAtomically', async t => {
  const f = await worktrees(t);
  const outside = join(f.root, 'outside');
  await mkdir(outside);
  const before = (await f.ok('inspect')).result;
  const denied = await f.raw('workspace-register', { workspace: { id: 'foreign', root: outside } });
  assert.notEqual(denied.code, 0);
  assert.deepEqual((await f.ok('inspect')).result, before);
});


// WORKSPACE-NEGATIVE: missing, foreign-repository and symlink roots cannot enter the registry.
// Expected: once a valid checkout proves the operation exists, every invalid request is atomic.
test('EXECUTION.workspace.invalidRootsAndReadOnlyInspection', async t => {
  const f = await worktrees(t);
  await f.ok('workspace-register', { workspace: { id: 'implementation', root: f.checkout } });
  const foreign = join(f.root, 'foreign-repository');
  await mkdir(foreign);
  execFileSync('git', ['-C', foreign, 'init'], { stdio: 'pipe' });
  const { symlink } = await import('node:fs/promises');
  const linked = join(f.root, 'linked-checkout');
  const invalidRoots = [
    ['missing', join(f.root, 'missing')],
    ['foreign', foreign],
    ['nested', join(f.project, '_work')],
  ];
  try {
    await symlink(f.checkout, linked, process.platform === 'win32' ? 'junction' : 'dir');
    invalidRoots.push(['symlink', linked]);
  } catch (error) {
    if (!['EPERM', 'EACCES'].includes(error.code)) throw error;
    t.diagnostic('ENVIRONMENT GAP: symlink/junction creation denied; link scenario unexecuted');
  }
  for (const [id, root] of invalidRoots) {
    const before = (await f.ok('inspect')).result;
    const denied = await f.raw('workspace-register', { workspace: { id, root } });
    assert.notEqual(denied.code, 0, `${id} root must be denied`);
    assert.deepEqual((await f.ok('inspect')).result, before, `${id} denial is atomic`);
  }
  const beforeQuery = (await f.ok('inspect')).result;
  await f.ok('workspaces');
  assert.deepEqual((await f.ok('inspect')).result, beforeQuery,
    'Read-only inspection must not update registry or revision');
});


// Prepare a real direct worker and current task grant for a selected execution checkout.
async function workspaceTask(f, id, workspaceId, {
  path = 'shared.mjs', resources = [], dependencies = [], role = 'backend', principal,
  scope = { read: [], write: [path] }, acceptancePolicy, verification,
} = {}) {
  const workerToken = secret();
  await f.ok('register', { worker: { id, hostId: `fixture-${id}`, role, mode: 'direct',
    capabilities: ['write'], workerToken, principal } });
  await f.ok('add', { task: { id, title: id, outcome: 'Workspace output', workspaceId,
    sourceRefs: [`fixture/work#${id}`], acceptanceRefs: [`fixture/accept#${id}`],
    eligibleRoles: [role], scope, resources, dependencies, acceptancePolicy, verification } });
  await f.ok('approve', { taskId: id, taskRevision: 1 });
  await f.ok('grant', { workerId: id, taskId: id, approvalRevision: 2 });
  return { taskId: id, taskRevision: 2, actorId: id, workerToken, claimToken: secret() };
}

// RESOURCES/CWD: distinct physical checkout files permit concurrency, global resources do not.
// Expected: forged JSON cwd cannot authorize a claim; real cwd claims acquire only their bindings.
test('EXECUTION.workspace.actualCwdAndCrossCheckoutReservations', async t => {
  const f = await worktrees(t);
  await f.ok('workspace-register', { workspace: { id: 'implementation', root: f.checkout } });
  const main = await workspaceTask(f, 'main-writer', 'main');
  const linked = await workspaceTask(f, 'linked-writer', 'implementation');
  const before = (await f.ok('inspect')).result;
  const wrongCwd = await f.at(f.project, 'claim', { ...linked, clientCwd: f.checkout });
  assert.notEqual(wrongCwd.code, 0, 'JSON cwd cannot replace actual process cwd');
  assert.deepEqual((await f.ok('inspect')).result, before);
  assert.equal((await f.at(f.project, 'claim', main)).code, 0);
  assert.equal((await f.at(f.checkout, 'claim', linked)).code, 0,
    'Same relative path in physically different checkouts must not conflict');
  const global = [{ kind: 'resource', key: 'shared-database', mode: 'exclusive' }];
  const first = await workspaceTask(f, 'global-main', 'main', { path: 'one.mjs', resources: global });
  const second = await workspaceTask(f, 'global-linked', 'implementation',
    { path: 'two.mjs', resources: global });
  assert.equal((await f.at(f.project, 'claim', first)).code, 0);
  const held = (await f.ok('inspect')).result;
  assert.notEqual((await f.at(f.checkout, 'claim', second)).code, 0);
  assert.deepEqual((await f.ok('inspect')).result, held,
    'Logical resource contention is Board-wide even across distinct physical worktrees');
});

// RESOURCES-ALIAS: two registered names for one physical checkout cannot bypass reservations.
// Expected: overlapping physical scope is rejected regardless of workspace label.
test('EXECUTION.workspace.samePhysicalCheckoutAliasIsProtected', async t => {
  const f = await worktrees(t);
  await f.ok('workspace-register', { workspace: { id: 'implementation', root: f.checkout } });
  const alias = await f.raw('workspace-register', { workspace: { id: 'alias', root: f.checkout } });
  if (alias.code !== 0) {
    assert.ok(alias.reply.error, 'Duplicate physical registry entry is explicitly rejected');
    return;
  }
  const first = await workspaceTask(f, 'first', 'implementation');
  const second = await workspaceTask(f, 'second', 'alias');
  assert.equal((await f.at(f.checkout, 'claim', first)).code, 0);
  const before = (await f.ok('inspect')).result;
  assert.notEqual((await f.at(f.checkout, 'claim', second)).code, 0);
  assert.deepEqual((await f.ok('inspect')).result, before);
});


// FILE-CASE: platform path semantics determine whether two spellings name the same physical file.
// Expected: Windows spelling aliases conflict; Linux distinct existing files can execute separately.
test('EXECUTION.workspace.existingFileCaseAliasesFollowPhysicalIdentity', async t => {
  const f = await worktrees(t);
  await writeFile(join(f.project, 'MixedCase.mjs'), 'one\n');
  if (process.platform !== 'win32') await writeFile(join(f.project, 'mixedcase.mjs'), 'two\n');
  const first = await workspaceTask(f, 'case-first', 'main', { path: 'MixedCase.mjs' });
  const second = await workspaceTask(f, 'case-second', 'main', { path: 'mixedcase.mjs' });
  assert.equal((await f.at(f.project, 'claim', first)).code, 0);
  const secondResult = await f.at(f.project, 'claim', second);
  if (process.platform === 'win32') assert.notEqual(secondResult.code, 0);
  else assert.equal(secondResult.code, 0);
});

// HARDLINK: a second physical filename cannot bypass exclusive file protection.
// Expected: a linked output scope is rejected before any assignment/reservation is committed.
test('EXECUTION.workspace.hardlinkedScopeRejected', async t => {
  const f = await worktrees(t);
  const { link } = await import('node:fs/promises');
  await writeFile(join(f.project, 'original.mjs'), 'protected\n');
  const owner = await workspaceTask(f, 'hardlink-writer', 'main', { path: 'original.mjs' });
  try { await link(join(f.project, 'original.mjs'), join(f.project, 'alias.mjs')); }
  catch (error) {
    if (!['EPERM', 'EACCES', 'ENOTSUP'].includes(error.code)) throw error;
    t.skip(`Hardlink unavailable: ${error.code}; requirement remains an environmental gap`);
    return;
  }
  const before = (await f.ok('inspect')).result;
  const denied = await f.at(f.project, 'claim', owner);
  assert.notEqual(denied.code, 0);
  assert.deepEqual((await f.ok('inspect')).result, before);
});

// REPLAY/DRIFT: an operation receipt cannot revive a checkout that moved after a valid claim.
// Expected: repeat operation revalidates membership/root and rejects without new allocation.
test('EXECUTION.workspace.movedCheckoutInvalidatesClaimReplay', async t => {
  const f = await worktrees(t);
  await f.ok('workspace-register', { workspace: { id: 'implementation', root: f.checkout } });
  const owner = await workspaceTask(f, 'moving-writer', 'implementation');
  const request = { ...owner, operationId: 'fixed-workspace-claim' };
  assert.equal((await f.at(f.checkout, 'claim', request)).code, 0);
  const before = (await f.ok('inspect')).result;
  const { rename } = await import('node:fs/promises');
  const moved = join(f.root, 'moved-checkout');
  await rename(f.checkout, moved);
  const replay = await f.at(moved, 'claim', request);
  assert.notEqual(replay.code, 0, 'Historical receipt must not bypass current workspace proof');
  assert.deepEqual((await f.ok('inspect')).result, before);
});


// GIT-ENV: inherited Git variables cannot convert a foreign directory into a registered checkout.
// Expected: verification uses actual root/common-directory/membership and leaves state unchanged.
test('EXECUTION.workspace.gitEnvironmentCannotForgeRepository', async t => {
  const f = await worktrees(t);
  const foreign = join(f.root, 'foreign');
  await mkdir(foreign);
  const before = (await f.ok('inspect')).result;
  const denied = await f.raw('workspace-register', { workspace: { id: 'forged', root: foreign } },
    { env: { GIT_DIR: join(f.project, '.git'), GIT_WORK_TREE: f.checkout,
      GIT_COMMON_DIR: join(f.project, '.git') } });
  assert.notEqual(denied.code, 0);
  assert.deepEqual((await f.ok('inspect')).result, before);
});

// SOURCE-WORKSPACE: typed source mappings must observe the selected checkout's actual contents.
// Expected: same relative source name with different content produces distinct observations.
test('EXECUTION.workspace.typedSourcesObserveSelectedCheckout', async t => {
  const f = await worktrees(t);
  await f.ok('workspace-register', { workspace: { id: 'implementation', root: f.checkout } });
  await writeFile(join(f.checkout, 'tracked.txt'), 'different linked checkout input\n');
  const fingerprints = [];
  for (const workspaceId of ['main', 'implementation']) {
    const id = `source-${workspaceId}`;
    await f.ok('add', { task: { id, title: id, outcome: 'Bound source observation',
      workspaceId, sourceRefs: [{ schemaVersion: 1, kind: 'work', path: 'tracked.txt',
        nativeTaskId: 'fixture-native', workspaceId }], acceptanceRefs: ['fixture/accept#source'],
      eligibleRoles: ['backend'], scope: { read: [], write: [] }, resources: [], dependencies: [] } });
    const observation = (await f.ok('source-check', { taskId: id })).result.observation;
    fingerprints.push(observation.checkedRefs[0].actualRevision);
    assert.match(fingerprints.at(-1), /^[a-f0-9]{64}$/);
  }
  assert.notEqual(fingerprints[0], fingerprints[1]);
});

// CWD-NESTING: being textually beneath main is insufficient when cwd enters another Git checkout.
// Expected: a nonmain production claim fails from an unregistered nested repository.
test('EXECUTION.workspace.unregisteredNestedCheckoutCwdRejected', async t => {
  const f = await worktrees(t);
  await f.ok('workspace-register', { workspace: { id: 'implementation', root: f.checkout } });
  const nested = join(f.checkout, 'nested');
  await mkdir(nested);
  execFileSync('git', ['-C', nested, 'init'], { stdio: 'pipe' });
  const owner = await workspaceTask(f, 'nested-cwd-writer', 'implementation');
  const before = (await f.ok('inspect')).result;
  const denied = await f.at(nested, 'claim', owner);
  assert.notEqual(denied.code, 0);
  assert.deepEqual((await f.ok('inspect')).result, before);
});


// SOURCE-DRIFT: cross-checkout source pins and grants must be rechecked before allocation.
// Expected: changing the bound input after grant blocks execution and creates no reservation.
test('EXECUTION.workspace.changedCrossCheckoutSourceInvalidatesGrant', async t => {
  const f = await worktrees(t);
  await f.ok('workspace-register', { workspace: { id: 'implementation', root: f.checkout } });
  const workerToken = secret();
  await f.ok('register', { worker: { id: 'source-writer', hostId: 'fixture-source-writer',
    role: 'backend', mode: 'direct', capabilities: ['write'], workerToken } });
  const source = { schemaVersion: 1, kind: 'work', path: 'tracked.txt',
    nativeTaskId: 'fixture-native', workspaceId: 'implementation' };
  await f.ok('add', { task: { id: 'source-bound', title: 'source-bound', outcome: 'Pinned source',
    sourceRefs: [source], acceptanceRefs: ['fixture/accept#source'], eligibleRoles: ['backend'],
    scope: { read: [], write: ['source-output.mjs'] }, resources: [], dependencies: [] } });
  const observed = (await f.ok('source-check', { taskId: 'source-bound' })).result.observation;
  const pinned = { ...source, expectedRevision: observed.checkedRefs[0].actualRevision };
  let task = (await f.ok('show', { taskId: 'source-bound' })).result.task;
  await f.ok('amend', { taskId: task.id, taskRevision: task.taskRevision,
    expectedInputRevision: task.inputRevision, reason: 'Pin linked checkout source',
    patch: { sourceRefs: [pinned] } });
  task = (await f.ok('show', { taskId: 'source-bound' })).result.task;
  await f.ok('approve', { taskId: task.id, taskRevision: task.taskRevision });
  task = (await f.ok('show', { taskId: 'source-bound' })).result.task;
  await f.ok('reconcile', { taskId: task.id, taskRevision: task.taskRevision,
    expectedInputRevision: task.inputRevision, decision: 'confirm', reason: 'Observed pinned source',
    sourceObservation: { available: true, revision: pinned.expectedRevision,
      evidenceRefs: ['fixture/source#observed'] } });
  task = (await f.ok('show', { taskId: 'source-bound' })).result.task;
  await f.ok('grant', { taskId: task.id, workerId: 'source-writer',
    approvalRevision: task.approvalRevision });
  await writeFile(join(f.checkout, 'tracked.txt'), 'changed after grant\n');
  const denied = await f.at(f.project, 'claim', { taskId: task.id,
    taskRevision: task.taskRevision, actorId: 'source-writer', workerToken, claimToken: secret() });
  assert.notEqual(denied.code, 0);
  const after = (await f.ok('inspect')).result;
  assert.ok(!after.assignments.some(item => item.taskId === task.id && item.active));
  assert.ok(!after.reservations.some(item => item.taskId === task.id && item.active));
});


// READ-SCOPE: string reads follow task workspace, while typed reads follow their explicit workspace.
// Expected: linked checkout read proceeds beside main write; explicit main read conflicts.
test('EXECUTION.workspace.readScopesUseDeclaredCheckout', async t => {
  const f = await worktrees(t);
  await f.ok('workspace-register', { workspace: { id: 'implementation', root: f.checkout } });
  const main = await workspaceTask(f, 'tracked-writer', 'main', { path: 'tracked.txt' });
  assert.equal((await f.at(f.project, 'claim', main)).code, 0);
  for (const [id, read, allowed] of [
    ['linked-read', ['tracked.txt'], true],
    ['main-read', [{ workspaceId: 'main', path: 'tracked.txt' }], false],
  ]) {
    const workerToken = secret();
    await f.ok('register', { worker: { id, hostId: `fixture-${id}`, role: 'backend',
      mode: 'direct', capabilities: ['read', 'write'], workerToken } });
    await f.ok('add', { task: { id, title: id, outcome: 'Correct read binding',
      workspaceId: 'implementation', sourceRefs: [`fixture/work#${id}`],
      acceptanceRefs: [`fixture/accept#${id}`], eligibleRoles: ['backend'],
      scope: { read, write: [] }, resources: [], dependencies: [] } });
    await f.ok('approve', { taskId: id, taskRevision: 1 });
    await f.ok('grant', { workerId: id, taskId: id, approvalRevision: 2 });
    const result = await f.at(f.checkout, 'claim', { taskId: id, taskRevision: 2,
      actorId: id, workerToken, claimToken: secret() });
    if (allowed) assert.equal(result.code, 0);
    else assert.notEqual(result.code, 0);
  }
});

// EMPTY-WORKSPACE-SOURCE: opaque source refs do not waive the declared checkout binding.
// Expected: source-check rejects moved nonmain roots even when no filesystem scopes exist.
test('EXECUTION.workspace.emptyScopeSourceCheckRevalidatesCheckout', async t => {
  const f = await worktrees(t);
  await f.ok('workspace-register', { workspace: { id: 'implementation', root: f.checkout } });
  await f.ok('add', { task: { id: 'empty', title: 'empty', outcome: 'Bound declaration',
    workspaceId: 'implementation', sourceRefs: ['opaque:declared'],
    acceptanceRefs: ['fixture/accept#empty'], eligibleRoles: ['backend'],
    scope: { read: [], write: [] }, resources: [], dependencies: [] } });
  const { rename } = await import('node:fs/promises');
  await rename(f.checkout, join(f.root, 'moved-empty-checkout'));
  const denied = await f.raw('source-check', { taskId: 'empty' });
  assert.notEqual(denied.code, 0, 'Empty scopes and opaque refs cannot skip checkout revalidation');
});

// EMPTY-WORKSPACE-AMEND: amendments cannot install unregistered checkout authority via empty scope.
// Expected: missing workspace fails atomically even when there are no read/write paths to validate.
test('EXECUTION.workspace.emptyScopeAmendRejectsMissingCheckout', async t => {
  const f = await worktrees(t);
  await f.ok('add', { task: { id: 'empty', title: 'empty', outcome: 'Bound declaration',
    sourceRefs: ['opaque:declared'], acceptanceRefs: ['fixture/accept#empty'],
    eligibleRoles: ['backend'], scope: { read: [], write: [] }, resources: [], dependencies: [] } });
  const before = (await f.ok('inspect')).result;
  const denied = await f.raw('amend', { taskId: 'empty', taskRevision: 1,
    expectedInputRevision: 1, reason: 'Attempt missing checkout', patch: { workspaceId: 'missing' } });
  assert.notEqual(denied.code, 0);
  assert.deepEqual((await f.ok('inspect')).result, before);
});

// Registered roots own the Git check. A supplied path never selects a different checkout.
test('workspace preflight reads only the bound checkout and detects missing runtime inputs', async t => {
  const f = await worktrees(t);
  const workspaceId = 'implementation';
  await f.ok('workspace-register', { workspace: { id: workspaceId, root: f.checkout } });
  const expectedHead = execFileSync('git', ['-C', f.checkout, 'rev-parse', 'HEAD'], { encoding: 'utf8' }).trim();
  const query = { workspaceId, expectedHead, expectedBranch: null,
    required: [{ path: 'tracked.txt', kind: 'file' }] };
  const before = (await f.ok('inspect')).result;
  assert.equal((await f.ok('workspace-preflight', query)).result.ready, true);
  await writeFile(join(f.project, 'demo.fixture'), 'only in main');
  const missing = await f.ok('workspace-preflight', { ...query, root: f.project,
    required: [...query.required, { path: 'demo.fixture', kind: 'file' }] });
  assert.deepEqual(missing.result, { ready: false, problems: [{ code: 'ASSET_MISSING', index: 1 }] });
  assert.deepEqual((await f.ok('inspect')).result, before);
});

// A planner must distinguish isolated bytes from destinations that would collide at integration.
test('schedule permits independent linked writers but holds overlapping targets and pending conflicts', async t => {
  const f = await worktrees(t);
  await f.ok('workspace-register', { workspace: { id: 'implementation', root: f.checkout } });
  await workspaceTask(f, 'first', 'main', { path: 'src/first' });
  await workspaceTask(f, 'linked', 'implementation', { path: 'src/second' });
  await workspaceTask(f, 'overlap', 'implementation', { path: 'src/first/nested' });
  const slots = [{ role: 'backend' }, { role: 'backend' }];
  const view = (await f.ok('schedule', { slots })).result;
  assert.deepEqual(view.selected.map(item => item.id), ['first', 'linked']);
  assert.equal(view.deferred[0].reason, 'batch-conflict');
  await f.ok('dispatch-next', { taskId: 'first', expectedRevision: view.revision, role: 'backend',
    slot: 0, slots, attemptId: 'first-run', evidenceRefs: ['fixture/host'] });
  const later = (await f.ok('schedule', { slots, taskIds: ['overlap'] })).result;
  assert.deepEqual(later.selected, []);
});

// Retirement is metadata-only. Require a clean exact checkout, no work to lose and no future ID reuse.
test('retire refuses active and dirty workspaces then preserves historical task and main liveness', async t => {
  const f = await worktrees(t);
  const workspaceId = 'implementation';
  const workspace = { id: workspaceId, root: f.checkout };
  await f.ok('workspace-register', { workspace });
  const expectedHead = execFileSync('git', ['-C', f.checkout, 'rev-parse', 'HEAD'], { encoding: 'utf8' }).trim();
  const retirement = { workspaceId, expectedHead, expectedBranch: null,
    writesStopped: true, processStopped: true, evidenceRefs: ['fixture/retained'] };
  const retire = async patch => f.raw('workspace-retire', { ...retirement,
    expectedRevision: (await f.ok('status')).boardRevision, ...patch });
  await workspaceTask(f, 'pending', workspaceId);
  assert.equal((await retire({})).reply.error.code, 'CONFLICT');
  await f.ok('cancel', { taskId: 'pending', taskRevision: 2, reason: 'Test canceled' });
  for (const patch of [{ workspaceId: 'main' }, { processStopped: false }, { evidenceRefs: [] },
    { expectedRevision: -1 }, { expectedHead: 'a'.repeat(40) }]) {
    assert.notEqual((await retire(patch)).code, 0);
  }
  await writeFile(join(f.checkout, 'tracked.txt'), 'unsaved edit');
  assert.notEqual((await retire({})).code, 0);
  await writeFile(join(f.checkout, 'tracked.txt'), 'disposable fixture\n');
  const retired = await retire({});
  assert.equal(retired.code, 0, JSON.stringify(retired.reply));
  assert.equal(retired.reply.result.retired, workspaceId);
  assert.equal(execFileSync('git', ['-C', f.checkout, 'rev-parse', 'HEAD'], { encoding: 'utf8' }).trim(),
    expectedHead, 'The Board cannot delete a checkout');
  execFileSync('git', ['-C', f.project, 'worktree', 'remove', f.checkout]);
  assert.deepEqual((await f.ok('workspaces')).result.workspaces.map(row => row.id), ['main']);
  assert.equal((await f.ok('show', { taskId: 'pending' })).result.task.state, 'canceled');
  assert.notEqual((await f.raw('workspace-register', { workspace: { id: workspaceId, root: f.project } })).code, 0);
  await workspaceTask(f, 'later', 'main');
  assert.equal((await f.ok('ready')).result.tasks.some(item => item.id === 'later'), true);
});

// Freeze task output through real claim and submit, leaving acceptance and release explicit.
async function submitWorkspaceTask(f, cwd, owner) {
  const claimed = await f.at(cwd, 'claim', owner);
  assert.equal(claimed.code, 0, JSON.stringify(claimed.reply));
  const submitted = await f.at(cwd, 'submit', {
    ...owner, assignmentId: claimed.reply.result.assignment.id,
    taskRevision: claimed.reply.result.task.taskRevision,
    writesStopped: true, processStopped: true, inputRevision: 'fixture/source#submitted',
    evidenceRefs: ['fixture/test#submitted'],
  });
  assert.equal(submitted.code, 0, JSON.stringify(submitted.reply));
  return submitted.reply.result.task;
}

async function acceptWorkspaceTask(f, cwd, owner) {
  const submitted = await submitWorkspaceTask(f, cwd, owner);
  const accepted = await f.ok('accept', {
    taskId: owner.taskId, taskRevision: submitted.taskRevision,
    gatesSatisfied: true, evidenceRefs: ['fixture/test#accepted'],
  });
  return accepted.result.task;
}

async function releaseWorkspaceTask(f, task) {
  await f.ok('release', {
    taskId: task.id, taskRevision: task.taskRevision, writesStopped: true, processStopped: true,
  });
}

function retirementFor(f) {
  const expectedHead = execFileSync('git', ['-C', f.checkout, 'rev-parse', 'HEAD'],
    { encoding: 'utf8' }).trim();
  return async workspaceId => f.raw('workspace-retire', {
    workspaceId, expectedHead, expectedBranch: null,
    writesStopped: true, processStopped: true, evidenceRefs: ['fixture/test#integrated'],
    expectedRevision: (await f.ok('status')).boardRevision,
  });
}

// A physical checkout shared by two IDs stays protected while either ID has consumers.
// After cleanup, retire the IDs in order and report the bindings that still hold the checkout.
test('retire aliases only after work, resource holds and downstream use finish', async t => {
  const f = await worktrees(t);
  await f.ok('workspace-register', { workspace: { id: 'first', root: f.checkout } });
  await f.ok('workspace-register', { workspace: { id: 'second', root: f.checkout } });
  const retire = retirementFor(f);
  const owner = await workspaceTask(f, 'linked-output', 'second');
  assert.equal((await retire('first')).reply.error.code, 'CONFLICT');

  const closed = await acceptWorkspaceTask(f, f.checkout, owner);
  assert.equal(closed.cleanupPending, true);
  assert.equal((await retire('first')).reply.error.code, 'CONFLICT');
  await releaseWorkspaceTask(f, closed);

  const consumer = await workspaceTask(f, 'main-consumer', 'main', {
    dependencies: [{ taskId: owner.taskId, gate: 'accepted-result' }],
  });
  assert.equal((await retire('first')).reply.error.code, 'CONFLICT');
  await f.ok('cancel', { taskId: consumer.taskId, taskRevision: 2, reason: 'Fixture consumer finished' });

  const first = await retire('first');
  assert.equal(first.code, 0, JSON.stringify(first.reply));
  assert.deepEqual(first.reply.result, {
    retired: 'first', checkoutRemoved: false,
    retainedBindings: [{ workspaceId: 'second', workspaceRevision: 1 }],
  });
  assert.deepEqual((await f.ok('workspaces')).result.workspaces.map(row => row.id), ['main', 'second']);
  const second = await retire('second');
  assert.equal(second.code, 0, JSON.stringify(second.reply));
  assert.deepEqual(second.reply.result, {
    retired: 'second', checkoutRemoved: false, retainedBindings: [],
  });
  assert.deepEqual((await f.ok('workspaces')).result.workspaces.map(row => row.id), ['main']);
  assert.equal((await f.ok('show', { taskId: owner.taskId })).result.task.state, 'closed');
  assert.notEqual((await f.raw('workspace-register', {
    workspace: { id: 'first', root: f.checkout },
  })).code, 0, 'A retired ID cannot identify a fresh binding even if the checkout remains');
});

// Closed results remain readable after the checkout is removed; neither the producer nor an
// indirect consumer can reopen or provide a new consumer with executable input.
test('retired workspace blocks reopen and new dependencies while preserving historical results', async t => {
  const f = await worktrees(t);
  await f.ok('workspace-register', { workspace: { id: 'implementation', root: f.checkout } });
  const retire = retirementFor(f);
  const cases = [
    { id: 'producer', workspace: 'implementation', cwd: f.checkout },
    { id: 'bridge', workspace: 'main', cwd: f.project, upstream: 'producer' },
    { id: 'consumer', workspace: 'main', cwd: f.project, upstream: 'bridge' },
  ];
  for (const { id, workspace, cwd, upstream } of cases) {
    const owner = await workspaceTask(f, id, workspace, {
      path: id + '.mjs', dependencies: upstream ? [{ taskId: upstream, gate: 'accepted-result' }] : [],
    });
    await releaseWorkspaceTask(f, await acceptWorkspaceTask(f, cwd, owner));
  }
  const retired = await retire('implementation');
  assert.equal(retired.code, 0, JSON.stringify(retired.reply));
  execFileSync('git', ['-C', f.project, 'worktree', 'remove', f.checkout]);

  const before = (await f.ok('inspect')).result;
  for (const { id } of cases) {
    const history = (await f.ok('show', { taskId: id })).result;
    assert.equal(history.task.state, 'closed');
    assert.ok(history.task.acceptedResult);
    const reopened = await f.raw('reopen', {
      taskId: id, taskRevision: history.task.taskRevision, reason: 'Fixture requested rework',
    });
    assert.notEqual(reopened.code, 0);
    assert.equal(reopened.reply.error.code, 'WORKSPACE_MISMATCH');
    assert.match(reopened.reply.error.message, /new task.*integration baseline/i);
    assert.deepEqual((await f.ok('show', { taskId: id })).result, history);
  }
  const newDependent = await f.raw('add', { task: {
    id: 'new-dependent', title: 'New dependent', outcome: 'Fixture result', workspaceId: 'main',
    sourceRefs: ['fixture/source#new-dependent'], acceptanceRefs: ['fixture/test#new-dependent'],
    eligibleRoles: ['backend'], scope: { read: [], write: ['later.mjs'] },
    dependencies: [{ taskId: 'consumer', gate: 'accepted-result' }],
  } });
  assert.equal(newDependent.reply.error.code, 'WORKSPACE_MISMATCH');
  assert.deepEqual((await f.ok('inspect')).result, before);

  // Changing a closed contract to main cannot erase the retired binding in its accepted result.
  const producer = (await f.ok('show', { taskId: 'producer' })).result.task;
  const amended = await f.ok('amend', {
    taskId: producer.id, taskRevision: producer.taskRevision,
    expectedInputRevision: producer.inputRevision, patch: { workspaceId: 'main' },
    reason: 'Fixture attempts to re-use the historical task on main',
  });
  assert.equal(amended.result.task.workspaceId, 'main');
  const afterAmend = await f.raw('reopen', {
    taskId: producer.id, taskRevision: amended.result.task.taskRevision, reason: 'Fixture requested rework',
  });
  assert.equal(afterAmend.reply.error.code, 'WORKSPACE_MISMATCH');
});

// An amended contract can lose its old workspace reference while a stopped assignment still
// holds reservations there; retirement succeeds only after that allocation is released.
test('retirement checks frozen workspace allocations after task scope changes', async t => {
  const f = await worktrees(t);
  await f.ok('workspace-register', { workspace: { id: 'implementation', root: f.checkout } });
  const retire = retirementFor(f);
  const owner = await workspaceTask(f, 'reassigned', 'implementation');
  const claimed = await f.at(f.checkout, 'claim', owner);
  assert.equal(claimed.code, 0, JSON.stringify(claimed.reply));
  const running = claimed.reply.result.task;
  const amended = await f.ok('amend', {
    taskId: owner.taskId, taskRevision: running.taskRevision,
    expectedInputRevision: running.inputRevision, patch: { workspaceId: 'main' },
    reason: 'Move the planned result to the integration baseline',
  });
  assert.equal(amended.result.task.workspaceId, 'main');
  const canceled = await f.ok('cancel', {
    taskId: owner.taskId, taskRevision: amended.result.task.taskRevision, reason: 'Stop the old run',
  });
  assert.equal(canceled.result.task.cleanupPending, true);
  const retained = await retire('implementation');
  assert.notEqual(retained.code, 0, 'Old checkout still has reservations');
  assert.equal(retained.reply.error.code, 'CONFLICT');
  await releaseWorkspaceTask(f, canceled.result.task);
  const retired = await retire('implementation');
  assert.equal(retired.code, 0, JSON.stringify(retired.reply));
});

// Two disjoint paths still share one checkout when its IDs are aliases. Check both a single batch
// and a fresh schedule after a pending host dispatch has claimed the first checkout.
test('schedule holds disjoint writers on aliases of the same physical checkout', async t => {
  const f = await worktrees(t);
  await f.ok('workspace-register', { workspace: { id: 'primary', root: f.checkout } });
  await f.ok('workspace-register', { workspace: { id: 'alias', root: f.checkout } });
  await workspaceTask(f, 'first', 'primary', { path: 'src/first.mjs' });
  await workspaceTask(f, 'second', 'alias', { path: 'src/second.mjs' });
  const slots = [{ role: 'backend' }, { role: 'backend' }];
  const view = (await f.ok('schedule', { slots })).result;
  assert.deepEqual(view.selected.map(item => item.id), ['first']);
  assert.deepEqual(view.deferred.map(({ id, reason }) => ({ id, reason })),
    [{ id: 'second', reason: 'batch-conflict' }]);

  await f.ok('dispatch-next', {
    taskId: 'first', expectedRevision: view.revision, role: 'backend', slot: view.selected[0].slot,
    slots, attemptId: 'alias-dispatch', evidenceRefs: ['fixture/host#ready'],
    workspaceChecks: [{ workspaceId: 'primary', expectedBranch: null, required: [],
      expectedHead: execFileSync('git', ['-C', f.checkout, 'rev-parse', 'HEAD'], { encoding: 'utf8' }).trim() }],
  });
  const afterDispatch = (await f.ok('schedule', { slots, taskIds: ['second'] })).result;
  assert.deepEqual(afterDispatch.selected, []);
});

// A valid preview does not prove the caller still has the approved branch and needed runtime assets.
// Missing checks must stop the host invitation. Removed assets must stop the later claim.
test('secondary dispatch and claim recheck the exact checkout and declared runtime assets', async t => {
  const f = await worktrees(t);
  const workspaceId = 'production';
  await f.ok('workspace-register', { workspace: { id: workspaceId, root: f.checkout } });
  const claim = await workspaceTask(f, 'production-job', workspaceId);
  const submittedSlots = [{ role: 'backend' }];
  const view = (await f.ok('schedule', { slots: submittedSlots })).result;
  const evidenceRefs = ['fixture/host'];
  const attempt = { role: 'backend', slot: 0, taskId: claim.taskId, attemptId: 'checkout',
    expectedRevision: view.revision, slots: submittedSlots, evidenceRefs };
  const expectedHead = execFileSync('git', ['-C', f.checkout, 'rev-parse', 'HEAD'], { encoding: 'utf8' }).trim();
  const check = { workspaceId, expectedHead, expectedBranch: null,
    required: [{ path: 'demo/skill.txt', kind: 'file' }] };
  const before = (await f.ok('inspect')).result;
  for (const checks of [undefined, [], [{ ...check, workspaceId: 'main' }], [check]]) {
    assert.notEqual((await f.raw('dispatch-next', { ...attempt, workspaceChecks: checks })).code, 0);
  }
  assert.deepEqual((await f.ok('inspect')).result, before);
  assert.deepEqual(view.selected[0].requiredWorkspaces, [workspaceId]);
  await mkdir(join(f.checkout, 'demo'));
  const asset = join(f.checkout, 'demo/skill.txt');
  const common = execFileSync('git', ['-C', f.checkout, 'rev-parse', '--path-format=absolute',
    '--git-common-dir'], { encoding: 'utf8' }).trim();
  await writeFile(join(common, 'info/exclude'), '/demo/\n');
  await writeFile(asset, 'test-only asset');
  await f.ok('dispatch-next', { ...attempt, workspaceChecks: [check] });
  const workerId = 'new-host';
  const token = secret();
  await f.ok('register', { worker: { id: workerId, hostId: 'fixture', role: 'backend', mode: 'direct',
    capabilities: ['write'], workerToken: token, principal: { hostId: 'fixture', agentId: workerId, evidenceRefs } } });
  await f.ok('record-dispatch', { taskId: claim.taskId, role: 'backend', status: 'known',
    attemptId: 'checkout', hostId: 'fixture', workerId, capacityObservation: { available: true, evidenceRefs },
    evidenceRefs });
  await f.ok('grant', { taskId: claim.taskId, workerId, approvalRevision: 2 });
  await rm(asset);
  const run = { ...claim, actorId: workerId, workerToken: token };
  const denied = await f.at(f.checkout, 'claim', run);
  assert.equal(denied.reply.error.code, 'CONFLICT');
  assert.deepEqual(denied.reply.error.details.problems, [{ code: 'ASSET_MISSING', index: 0 }]);
  assert.equal((await f.ok('schedule')).result.pending[0].status, 'known');
  await writeFile(asset, 'test-only asset');
  assert.equal((await f.at(f.checkout, 'claim', run)).code, 0);
  assert.deepEqual((await f.ok('schedule')).result.pending, []);
});

// The main-workspace producer was accepted with a review performed in a linked checkout.
// The review checkout remains required until its active downstream consumer releases the work.
test('retirement preserves active consumers of independent acceptance evidence', async t => {
  const f = await worktrees(t);
  await f.ok('workspace-register', { workspace: { id: 'review', root: f.checkout } });
  const retire = retirementFor(f);
  const principal = id => ({
    hostId: 'fixture-host', agentId: id, evidenceRefs: ['fixture/host#observed'],
  });
  const producer = await workspaceTask(f, 'producer', 'main', {
    path: 'src/producer.txt', principal: principal('producer'),
    acceptancePolicy: { requiredChecks: [{ id: 'review', kind: 'independent-test' }] },
  });
  await releaseWorkspaceTask(f, await submitWorkspaceTask(f, f.project, producer));
  const reviewer = await workspaceTask(f, 'reviewer', 'review', {
    role: 'team-tester', principal: principal('reviewer'),
    scope: { read: ['src/producer.txt'], write: [] },
    dependencies: [{ taskId: producer.taskId, gate: 'frozen-submission' }],
    verification: { kind: 'independent-test', subjectTaskId: producer.taskId },
  });
  const reviewed = await acceptWorkspaceTask(f, f.checkout, reviewer);
  await releaseWorkspaceTask(f, reviewed);
  const producerShow = (await f.ok('show', { taskId: producer.taskId })).result;
  const accepted = await f.ok('accept', {
    taskId: producer.taskId, taskRevision: producerShow.task.taskRevision, gatesSatisfied: true,
    evidenceRefs: ['fixture/test#accepted-with-review'],
    checkResults: [{
      checkId: 'review', taskId: reviewer.taskId, submissionId: reviewed.acceptedResult.submissionId,
    }],
  });
  const proof = accepted.result.task.acceptedResult;
  assert.deepEqual(proof.workspaceBindings.map(binding => binding.workspaceId), ['main']);
  assert.ok(proof.checkBindings[0].workspaceBindings.some(binding => binding.workspaceId === 'review'));

  const consumer = await workspaceTask(f, 'consumer', 'main', {
    path: 'src/consumer.txt', dependencies: [{ taskId: producer.taskId, gate: 'accepted-result' }],
  });
  const consumed = await f.at(f.project, 'claim', consumer);
  assert.equal(consumed.code, 0, JSON.stringify(consumed.reply));
  assert.equal(consumed.reply.result.assignment.inputBindings[0].taskId, producer.taskId);
  const before = (await f.ok('inspect')).result;
  const denied = await retire('review');
  assert.equal(denied.reply.error?.code, 'CONFLICT',
    'The active consumer still relies on the review checkout');
  assert.deepEqual((await f.ok('inspect')).result, before);

  // A new dependency declaration cannot release an already-bound allocation's consumed evidence.
  const running = consumed.reply.result.task;
  const amended = await f.ok('amend', {
    taskId: consumer.taskId, taskRevision: running.taskRevision,
    expectedInputRevision: running.inputRevision, patch: { dependencies: [] },
    reason: 'Fixture removes the dependency from the next planned attempt',
  });
  const canceled = await f.ok('cancel', {
    taskId: consumer.taskId, taskRevision: amended.result.task.taskRevision,
    reason: 'Fixture finished using this independent evidence',
  });
  assert.equal(canceled.result.task.cleanupPending, true);
  assert.equal((await retire('review')).reply.error?.code, 'CONFLICT',
    'The consumer has an unreleased allocation bound to the previous evidence');
  await releaseWorkspaceTask(f, canceled.result.task);
  const retired = await retire('review');
  assert.equal(retired.code, 0, JSON.stringify(retired.reply));
  assert.deepEqual((await f.ok('show', { taskId: producer.taskId })).result.task.acceptedResult, proof);
});

// An amendment changes intended writes but leaves old physical reservations on the assignment.
// Disjoint writers using either old workspace ID wait through cancellation and can run after release.
test('schedule protects old physical writer holds across amend and cancel until release', async t => {
  const f = await worktrees(t);
  await f.ok('workspace-register', { workspace: { id: 'old', root: f.checkout } });
  await f.ok('workspace-register', { workspace: { id: 'alias', root: f.checkout } });
  const writer = await workspaceTask(f, 'old-writer', 'old', { path: 'src/old.txt' });
  await workspaceTask(f, 'replacement', 'old', { path: 'src/replacement.txt' });
  await workspaceTask(f, 'alias-replacement', 'alias', { path: 'src/alias-replacement.txt' });
  const active = await f.at(f.checkout, 'claim', writer);
  assert.equal(active.code, 0, JSON.stringify(active.reply));
  const task = active.reply.result.task;
  const amended = await f.ok('amend', {
    taskId: task.id, taskRevision: task.taskRevision, expectedInputRevision: task.inputRevision,
    patch: { workspaceId: 'main' }, reason: 'Fixture moves intended work to main',
  });
  assert.equal(amended.result.task.workspaceId, 'main');

  const ids = ['replacement', 'alias-replacement'];
  const selections = async () => {
    const selected = [];
    for (const id of ids) {
      const view = (await f.ok('schedule', { slots: [{ role: 'backend' }], taskIds: [id] })).result;
      selected.push(view.selected.map(item => item.id));
    }
    return selected;
  };
  const afterAmend = await selections();
  const canceled = await f.ok('cancel', {
    taskId: task.id, taskRevision: amended.result.task.taskRevision, reason: 'Fixture stops the old writer',
  });
  assert.equal(canceled.result.task.cleanupPending, true);
  const afterCancel = await selections();
  await releaseWorkspaceTask(f, canceled.result.task);
  const afterRelease = await selections();

  for (const id of ids) {
    await f.ok('cancel', { taskId: id, taskRevision: 2, reason: 'Fixture did not dispatch candidates' });
  }
  const retire = retirementFor(f);
  assert.equal((await retire('old')).code, 0);
  assert.equal((await retire('alias')).code, 0);
  assert.deepEqual({ afterAmend, afterCancel, afterRelease }, {
    afterAmend: [[], []],
    afterCancel: [[], []],
    afterRelease: [['replacement'], ['alias-replacement']],
  });
});

// A reviewer can run in main while inspecting a different checkout. A clean HEAD switch
// after invitation must stop the claim even if the original path and branch still exist.
test('read-only checkout is pinned at dispatch and checked again at claim', t =>
  checkReadPin(t, false));

// A report may dirty its own output directory, but must not mask a changed input or revision.
test('mixed checkout keeps the read pin while allowing declared reports', t =>
  checkReadPin(t, true));

async function checkReadPin(t, withReport) {
  const f = await worktrees(t);
  const workspaceId = 'slice';
  await f.ok('workspace-register', { workspace: { id: workspaceId, root: f.checkout } });
  const role = 'team-tester';
  const claim = await workspaceTask(f, 'case', 'main', {
    role, scope: { read: [{ workspaceId, path: 'tracked.txt' }],
      write: withReport ? [{ workspaceId, path: 'reports' }] : [] },
  });
  const slots = [{ role }];
  // A valid manual grant alone cannot establish the revision of the other checkout.
  const manual = await f.at(f.project, 'claim', claim);
  assert.equal(manual.reply.error?.code, 'RECOVERY_REQUIRED');
  const ready = (await f.ok('ready')).result.tasks;
  assert.ok(!ready.some(row => row.id === claim.taskId));
  const view = (await f.ok('schedule', { slots })).result;
  assert.deepEqual(view.selected[0].requiredWorkspaces, [workspaceId]);
  const evidenceRefs = ['fixture/observed'];
  const attempt = { taskId: claim.taskId, attemptId: 'read', role, slots, slot: 0,
    expectedRevision: view.revision, evidenceRefs };
  assert.equal((await f.raw('dispatch-next', attempt)).reply.error.code, 'INVALID_INPUT');
  const git = (...args) => execFileSync('git', ['-C', f.checkout, ...args],
    { encoding: 'utf8', stdio: 'pipe' }).trim();
  const expectedHead = git('rev-parse', 'HEAD');
  await f.ok('dispatch-next', { ...attempt, workspaceChecks: [
    { workspaceId, expectedHead, expectedBranch: null, required: [] },
  ] });
  const workerId = 'read-worker';
  const workerToken = secret();
  await f.ok('register', { worker: { id: workerId, hostId: 'fixture', role, mode: 'direct',
    capabilities: ['write'], workerToken, principal: { hostId: 'fixture', agentId: workerId, evidenceRefs } } });
  await f.ok('record-dispatch', { taskId: claim.taskId, role, status: 'known', attemptId: 'read',
    hostId: 'fixture', workerId, capacityObservation: { available: true, evidenceRefs }, evidenceRefs });
  await f.ok('grant', { taskId: claim.taskId, workerId, approvalRevision: 2 });
  const payload = { ...claim, actorId: workerId, workerToken, operationId: 'read-pin-claim' };
  git('-c', 'user.name=Fixture', '-c', 'user.email=fixture@example.invalid',
    '-c', 'core.hooksPath=NUL', 'commit', '--allow-empty', '-m', 'New revision');
  const denied = await f.at(f.project, 'claim', payload);
  assert.equal(denied.reply.error.code, 'CONFLICT');
  assert.equal((await f.ok('schedule')).result.pending[0].status, 'known');
  git('switch', '--detach', expectedHead);
  const assigned = await f.at(f.project, 'claim', payload);
  assert.equal(assigned.code, 0, JSON.stringify(assigned.reply.error));
  const submission = {
    ...payload, operationId: 'read-pin-submit', assignmentId: assigned.reply.result.assignment.id,
    taskRevision: 3, inputRevision: 'fixture-frozen', writesStopped: true, processStopped: true,
    evidenceRefs: ['fixture/review'],
  };
  // A receipt for the correct revision must not attest the same path at a later revision.
  git('-c', 'user.name=Fixture', '-c', 'user.email=fixture@example.invalid',
    '-c', 'core.hooksPath=NUL', 'commit', '--allow-empty', '-m', 'Post-claim drift');
  assert.equal((await f.at(f.project, 'claim', payload)).reply.error?.code, 'CONFLICT');
  assert.equal((await f.at(f.project, 'submit', submission)).reply.error?.code, 'CONFLICT');
  git('switch', '--detach', expectedHead);
  if (withReport) {
    await mkdir(join(f.checkout, 'reports'), { recursive: true });
    await writeFile(join(f.checkout, 'reports', 'result.txt'), 'legitimate report');
    assert.equal((await f.at(f.project, 'claim', payload)).code, 0);
    const neighbor = join(f.checkout, 'reports-other.txt');
    await writeFile(neighbor, 'outside approved output');
    assert.equal((await f.at(f.project, 'submit', submission)).reply.error?.code, 'CONFLICT');
    await rm(neighbor);
  }
  assert.equal((await f.at(f.project, 'submit', submission)).code, 0);
}
