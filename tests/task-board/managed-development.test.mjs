/** Exercise the public CLI, real Git and two concurrent processes. No user repository is mutated. */
import assert from 'node:assert/strict';
import { execFile, execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import test from 'node:test';
import { promisify } from 'node:util';
import { DatabaseSync } from 'node:sqlite';
import { integrationPaths } from '../../packages/task-board/src/cli/local-resources.mjs';
import { openBoard } from '../../packages/task-board/src/storage/index.mjs';
import { fixture, secret } from './helpers.mjs';

const role = 'team-backend-engineer';
const goalId = 'checkout';
const evidenceRefs = ['fixture/observed-process'];
const slots = [{ role }, { role }];
const capacityObservation = { available: true, evidenceRefs };
const stopped = { writesStopped: true, processStopped: true };
const git = (cwd, ...args) => execFileSync('git', args, { cwd, encoding: 'utf8' }).trim();
const head = cwd => git(cwd, 'rev-parse', 'HEAD');

function seed(root) {
  git(root, 'init', '-b', 'integration');
  git(root, 'config', 'user.name', 'Local Test');
  git(root, 'config', 'user.email', 'fixture@example.invalid');
  writeFileSync(join(root, '.gitignore'), '/_work/\n');
  writeFileSync(join(root, 'schema.json'), '{}');
  git(root, 'add', '.gitignore', 'schema.json');
  git(root, 'commit', '-m', 'baseline');
}

// Neither worker writes until it sees the other process ready in a separate runtime directory.
async function develop(ws, value, peer) {
  await promisify(execFile)(process.execPath, ['-e', `
    const fs = require('node:fs');
    const [file, value, signal, peer] = process.argv.slice(1);
    fs.writeFileSync(signal, 'ready');
    const deadline = Date.now() + 10000;
    while (peer && !fs.existsSync(peer)) {
      if (Date.now() > deadline) throw Error('No concurrent peer');
      Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 20);
    }
    fs.writeFileSync(file, value);
    if (fs.readFileSync(file, 'utf8') !== value) throw Error('self-check failed');
    const run = (...args) => require('node:child_process').execFileSync('git', args);
    run('add', '--', file);
    run('commit', '-m', 'change ' + file);
  `, ws.writePaths[0], String(value), join(ws.resources.runtimeRoot, 'ready'),
  peer ? join(peer.resources.runtimeRoot, 'ready') : ''], { cwd: ws.root });
}

// A per-writer self-check may pass and the joint invariant still fail. Repair only the faulty branch.
test('two writers integrate, recover the original author and retire after a passing retest', async t => {
  const f = await fixture(t, { prepareProject: seed });
  const manage = async body => (await f.ok('workspace-manage', { approved: true,
    expectedRevision: (await f.ok('schedule')).boardRevision, ...body })).result;
  const baseCommit = head(f.project);
  const writers = ['price', 'tax'].map(id => ({ id, writePaths: [id + '.txt'],
    resources: { assets: ['schema.json'], build: 'dist', database: 'local', ports: ['http'] } }));
  const prepared = await manage({ action: 'prepare', baseCommit, writers, hostSupported: true });
  assert.equal(prepared.reasonCode, 'PREPARED', JSON.stringify(prepared));
  const [price, tax] = prepared.workspaces;
  const checks = ws => [{ workspaceId: ws.id, expectedHead: head(ws.root),
    expectedBranch: ws.branch, required: [{ path: 'schema.json', kind: 'file' }] }];
  for (const { id, root } of prepared.workspaces) {
    await f.ok('workspace-register', { workspace: { id, root } });
  }
  const started = await f.ok('orchestrate-start', { goalId, slots, contractApproved: true,
    packages: writers.map(({ id, writePaths }) => ({ kind: 'development', interruptible: true,
      task: { id, workspaceId: id, eligibleRoles: [role], title: id, outcome: 'quote',
        sourceRefs: ['fixture/spec'], acceptanceRefs: ['fixture/total'],
        scope: { read: [], write: writePaths } } })) });
  const batch = await f.ok('orchestrate-next', { goalId, slots, expectedRevision: started.boardRevision,
    evidenceRefs, workspaceChecks: { price: checks(price), tax: checks(tax) } });
  assert.equal(batch.result.actions.length, 2);
  const claims = new Map();
  for (const action of batch.result.actions) {
    const workerId = 'worker-' + action.id;
    const hostId = 'local';
    const claimToken = secret();
    const { result } = await f.ok('orchestrate-bind', { ...action, goalId, role, workerId, hostId,
      capacityObservation, claimToken, status: 'known', evidenceRefs,
      worker: { id: workerId, hostId, role, mode: 'lead-recorded', capabilities: ['write'],
        workerToken: secret(), principal: { hostId, agentId: workerId, evidenceRefs } } });
    claims.set(action.id, { assignmentId: result.assignment.id, workerId, claimToken });
  }
  const show = async taskId => (await f.ok('show', { taskId })).result.task;
  const submit = async ws => {
    const inputRevision = head(ws.root);
    await f.ok('orchestrate-result', { goalId, release: true, slots, report: {
      taskId: ws.id, taskRevision: (await show(ws.id)).taskRevision, ...claims.get(ws.id),
      action: 'submit', inputRevision, ...stopped, reportEvidenceRefs: evidenceRefs, evidenceRefs,
      selfTests: [{ boundary: 'backend', outcome: 'passed', evidenceRef: evidenceRefs[0], inputRevision }],
    } });
  };
  const targetBranch = 'integration';
  const integrate = async ws => {
    const result = await manage({ action: 'integrate', id: ws.id, taskId: ws.id,
      taskRevision: (await show(ws.id)).taskRevision, commit: head(ws.root), ...stopped,
      targetBranch, targetCommit: head(f.project), allowMerge: true });
    assert.equal(result.integrated, true, JSON.stringify(result));
  };
  await Promise.all([develop(price, 100, tax), develop(tax, 1, price)]);
  await submit(price);
  await submit(tax);
  // A string matching a commit is insufficient without a current freeze on this task.
  const wrong = await f.raw('workspace-manage', { action: 'integrate', approved: true,
    expectedRevision: (await f.ok('schedule')).boardRevision, id: price.id, taskId: price.id,
    taskRevision: (await show(price.id)).taskRevision, commit: head(tax.root), ...stopped,
    targetBranch, targetCommit: head(f.project) });
  assert.equal(wrong.reply.error.code, 'CONFLICT');
  assert.equal(head(f.project), baseCommit);
  await integrate(price);
  await integrate(tax);
  const total = () => [price, tax].reduce((sum, ws) =>
    sum + Number(readFileSync(join(f.project, ws.writePaths[0]), 'utf8')), 0);
  assert.equal(total(), 101);
  const { repair } = await show('tax');
  const claimToken = secret();
  const resumed = (await f.ok('resume-repair', { ...repair, claimToken, reason: 'Expected 10% tax',
    attemptId: 'fix-tax', capacityObservation, evidenceRefs, workspaceChecks: checks(tax) })).result;
  assert.notEqual(resumed.assignment.id, claims.get('tax').assignmentId);
  assert.equal(resumed.assignment.workerId, 'worker-tax');
  claims.set('tax', { workerId: 'worker-tax', claimToken, assignmentId: resumed.assignment.id });
  await develop(tax, 10);
  await submit(tax);
  await integrate(tax);
  assert.equal(total(), 110);
  for (const ws of [price, tax]) {
    await f.ok('accept', { taskId: ws.id, taskRevision: (await show(ws.id)).taskRevision,
      evidenceRefs, gatesSatisfied: true, checkResults: [] });
  }
  assert.equal((await f.ok('orchestrate-status', { goalId, slots })).result.closed, true);
  // Retiring a logical ID must not delete a second registration of the same physical tree.
  await f.ok('workspace-register', { workspace: { id: 'alias', root: price.root } });
  for (const ws of [price, tax]) {
    const commit = head(ws.root);
    await f.ok('workspace-retire', { workspaceId: ws.id, expectedHead: commit, ...stopped,
      expectedBranch: ws.branch, expectedRevision: (await f.ok('schedule')).boardRevision, evidenceRefs });
    if (ws === price) {
      const denied = await f.raw('workspace-manage', { action: 'cleanup', approved: true,
        expectedRevision: (await f.ok('schedule')).boardRevision, id: ws.id, commit, targetBranch, ...stopped });
      assert.equal(denied.reply.error.code, 'CONFLICT');
      assert.ok(existsSync(ws.root));
      await f.ok('workspace-retire', { workspaceId: 'alias', expectedHead: commit, ...stopped,
        expectedBranch: ws.branch, expectedRevision: (await f.ok('schedule')).boardRevision, evidenceRefs });
    }
    const result = await manage({ action: 'cleanup', id: ws.id, commit, targetBranch, ...stopped });
    assert.equal(result.removed, true, JSON.stringify(result));
    assert.equal(existsSync(ws.root), false);
  }
});

// An older project may protect only the Board. Do not expose new Git or runtime files.
test('workspace preparation requires ignored output and the current Lead revision', async t => {
  const f = await fixture(t, { prepareProject(root) {
    seed(root);
    writeFileSync(join(root, '.gitignore'), '/_work/board/\n');
    git(root, 'commit', '-am', 'old policy');
  } });
  const body = { action: 'prepare', approved: true, expectedRevision: (await f.ok('schedule')).boardRevision,
    hostSupported: true, baseCommit: head(f.project), writers: [{ id: 'demo', writePaths: ['item.txt'] }] };
  for (const [override, code] of [[{ leadToken: secret() }, 'UNAUTHORIZED'],
    [{ expectedRevision: -1 }, 'CONFLICT'], [{}, 'ARTIFACTS']]) {
    const { reply } = await f.raw('workspace-manage', { ...body, ...override });
    assert.equal(reply.error.code, code);
  }
  assert.equal(existsSync(join(f.project, '_work/team-workspaces')), false);
  assert.equal(git(f.project, 'status', '--porcelain'), '');
});

// The precondition and local effect share a writer lock. A racing claim can only run afterwards.
test('local effects exclude concurrent Board mutations without bumping the cursor', async t => {
  const f = await fixture(t);
  const board = openBoard({ projectRoot: f.project, boardPath: f.board });
  const second = new DatabaseSync(join(f.board, 'board.sqlite'));
  try {
    const revision = board.metadata().boardRevision;
    board.read(() => {
      assert.throws(() => second.exec('BEGIN IMMEDIATE'), error => error.errcode === 5);
    }, { excludeWriters: true });
    second.exec('BEGIN IMMEDIATE');
    second.exec('ROLLBACK');
    assert.equal(board.metadata().boardRevision, revision);
  } finally {
    second.close();
    board.close();
  }
});

// A grant for the same path on a sibling checkout cannot authorize integration here.
test('integration retains only grants on the selected source workspace', () => {
  const write = [{ workspaceId: 'tax', path: 'price.txt' }];
  const task = { workspaceId: 'price', scope: { write } };
  assert.throws(() => integrationPaths(task, 'price'), { code: 'UNAUTHORIZED' });
  write.push('local.txt', { workspaceId: 'price', path: 'explicit.txt' });
  assert.deepEqual(integrationPaths(task, 'price'), ['local.txt', 'explicit.txt']);
});
