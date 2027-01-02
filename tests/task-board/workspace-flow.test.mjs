/** Exercise workspace-management decisions against disposable repositories and real Git refs. */
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { manageWorkspace } from '../../packages/task-board/src/runtime/workspace-manager.mjs';

function git(root, ...args) {
  return execFileSync('git', ['-C', root, ...args], { encoding: 'utf8' }).trim();
}

function repo(t) {
  const root = mkdtempSync(path.join(tmpdir(), 'team-workspaces-'));
  t.after(() => rmSync(root, { recursive: true }));
  git(root, 'init', '-b', 'main');
  git(root, 'config', 'user.name', 'Workspace Test');
  git(root, 'config', 'user.email', 'workspace@example.test');
  git(root, 'config', 'core.autocrlf', 'false');
  writeFileSync(path.join(root, 'a.txt'), 'a\n');
  writeFileSync(path.join(root, 'b.txt'), 'b\n');
  writeFileSync(path.join(root, '.gitignore'), 'local-output/\n');
  git(root, 'add', '.');
  git(root, 'commit', '-m', 'base');
  return { root, baseCommit: git(root, 'rev-parse', 'HEAD') };
}

function request(baseCommit, writers) {
  return { action: 'prepare', baseCommit, writers, hostSupported: true, approved: true };
}

function commitChange(root, file, value) {
  writeFileSync(path.join(root, file), value);
  git(root, 'add', '--', file);
  git(root, 'commit', '-m', 'change ' + file);
  return git(root, 'rev-parse', 'HEAD');
}

function integrate(root, id, commit, targetCommit, allowMerge = false) {
  return manageWorkspace(root, {
    action: 'integrate', approved: true, targetBranch: 'main', id, commit, targetCommit, allowMerge,
  });
}

function cleanup(root, id, commit) {
  return manageWorkspace(root, { action: 'cleanup', approved: true, targetBranch: 'main', id, commit });
}

test('plan is read-only and approval, overlapping writer scopes and host capability gate preparation', async t => {
  const { root, baseCommit } = repo(t);
  const input = request(baseCommit, [{ id: 'first', writePaths: ['a.txt'] }]);
  const plan = manageWorkspace(root, { ...input, action: 'plan' });
  assert.equal(plan.mode, 'isolated');
  assert.equal(existsSync(plan.workspaces[0].root), false);
  assert.equal((await manageWorkspace(root, { ...input, approved: false })).reasonCode,
    'APPROVAL_REQUIRED');
  const unsupported = { ...input, hostSupported: false, fallbackMode: 'proposal' };
  assert.deepEqual(
    (({ mode, reasonCode }) => ({ mode, reasonCode }))(await manageWorkspace(root, unsupported)),
    { mode: 'proposal', reasonCode: 'HOST_UNSUPPORTED' },
  );
  const overlap = { ...input, writers: [...input.writers, { id: 'second', writePaths: ['a.txt'] }] };
  assert.equal((await manageWorkspace(root, overlap)).reasonCode, 'WRITER_SCOPE_OVERLAP');
  assert.equal(git(root, 'branch', '--list'), '* main');
});

test('required changes and missing assets cause explicit fallback without copying working inputs', async t => {
  const { root, baseCommit } = repo(t);
  writeFileSync(path.join(root, 'b.txt'), 'uncommitted\n');
  const input = request(baseCommit,
    [{ id: 'first', writePaths: ['a.txt'], requiredInputs: ['b.txt'] }]);
  assert.equal((await manageWorkspace(root, input)).reasonCode, 'DIRTY_REQUIRED_INPUT');
  assert.equal(readFileSync(path.join(root, 'b.txt'), 'utf8'), 'uncommitted\n');
  const missing = request(baseCommit,
    [{ id: 'first', writePaths: ['a.txt'], resources: { assets: ['runtime.json'] } }]);
  assert.equal((await manageWorkspace(root, missing)).reasonCode, 'BASE_INPUT_MISSING');
  assert.equal(git(root, 'branch', '--list'), '* main');
});

test('the approved pin supplies tracked resources while newer committed data stays in main', async t => {
  const { root, baseCommit } = repo(t);
  const tip = commitChange(root, 'b.txt', 'current\n');
  const prepared = await manageWorkspace(root, request(baseCommit, [
    { id: 'pinned', writePaths: ['a.txt'], resources: { assets: ['b.txt'] } },
  ]));
  assert.equal(prepared.reasonCode, 'PREPARED', JSON.stringify(prepared));
  assert.equal(readFileSync(prepared.workspaces[0].resources.assets[0], 'utf8'), 'b\n');
  assert.equal(git(root, 'rev-parse', 'HEAD'), tip);
  assert.equal(readFileSync(path.join(root, 'b.txt'), 'utf8'), 'current\n');
});

test('declared inputs requiring a Git filter are not silently used as materialized assets', async t => {
  const { root } = repo(t);
  const baseCommit = commitChange(root, '.gitattributes', 'b.txt filter=external\n');
  const prepared = await manageWorkspace(root, request(baseCommit, [
    { id: 'filtered', writePaths: ['a.txt'], resources: { assets: ['b.txt'] } },
  ]));
  assert.equal(prepared.reasonCode, 'BASE_INPUT_FILTERED');
  assert.equal(git(root, 'branch', '--list'), '* main');
});

test('two pinned writers have separate runtime resources and exact commits integrate in sequence', async t => {
  const { root, baseCommit } = repo(t);
  const resources = { assets: ['b.txt'], directories: ['output'], build: 'build',
    cache: 'cache', database: 'state', ports: ['http'] };
  const prepared = await manageWorkspace(root, request(baseCommit, [
    { id: 'first', writePaths: ['a.txt'], resources },
    { id: 'second', writePaths: ['b.txt'], resources },
  ]));
  assert.equal(prepared.reasonCode, 'PREPARED', JSON.stringify(prepared));
  const [first, second] = prepared.workspaces;
  assert.equal(git(first.root, 'rev-parse', 'HEAD'), baseCommit);
  assert.equal(git(second.root, 'rev-parse', 'HEAD'), baseCommit);
  assert.notEqual(first.resources.database, second.resources.database);
  assert.equal(existsSync(first.resources.cache), true);
  assert.deepEqual(first.resources.ports, { http: 0 });
  assert.equal(readFileSync(second.resources.assets[0], 'utf8'), 'b\n');

  const firstCommit = commitChange(first.root, 'a.txt', 'first\n');
  const secondCommit = commitChange(second.root, 'b.txt', 'second\n');
  const early = await cleanup(root, 'first', firstCommit);
  assert.equal(early.reasonCode, 'COMMIT_NOT_INTEGRATED');
  assert.equal(existsSync(first.root), true);
  const ff = await integrate(root, 'first', firstCommit, baseCommit);
  assert.equal(ff.resultCommit, firstCommit);
  assert.equal(git(root, 'rev-parse', 'HEAD'), firstCommit);
  const divergent = await integrate(root, 'second', secondCommit, firstCommit);
  assert.equal(divergent.reasonCode, 'MERGE_APPROVAL_REQUIRED');
  const merged = await integrate(root, 'second', secondCommit, firstCommit, true);
  assert.equal(merged.integrated, true);
  assert.equal(git(root, 'rev-parse', 'HEAD^2'), secondCommit);
  assert.equal(readFileSync(path.join(root, 'a.txt'), 'utf8'), 'first\n');
  assert.equal(readFileSync(path.join(root, 'b.txt'), 'utf8'), 'second\n');

  assert.equal((await cleanup(root, 'first', firstCommit)).removed, true);
  assert.equal((await cleanup(root, 'second', secondCommit)).removed, true);
  assert.equal(existsSync(first.root), false);
  assert.equal(existsSync(second.root), false);
  assert.equal(git(root, 'rev-parse', 'team/workspace/first'), firstCommit);
  assert.equal(existsSync(first.resources.cache), true);
});

test('integration preserves a dirty target and leaves no merge state after a conflict', async t => {
  const { root, baseCommit } = repo(t);
  const prepared = await manageWorkspace(root,
    request(baseCommit, [{ id: 'first', writePaths: ['a.txt'] }]));
  assert.equal(prepared.reasonCode, 'PREPARED', JSON.stringify(prepared));
  const commit = commitChange(prepared.workspaces[0].root, 'a.txt', 'other\n');
  writeFileSync(path.join(root, 'b.txt'), 'dirty\n');
  assert.equal((await integrate(root, 'first', commit, baseCommit)).reasonCode, 'DIRTY_TARGET');
  assert.equal(readFileSync(path.join(root, 'b.txt'), 'utf8'), 'dirty\n');
  git(root, 'restore', 'b.txt');
  const target = commitChange(root, 'a.txt', 'target\n');
  assert.equal((await integrate(root, 'first', commit, baseCommit)).reasonCode, 'TARGET_MOVED');
  assert.equal((await integrate(root, 'first', commit, target, true)).reasonCode, 'MERGE_CONFLICT');
  assert.equal(git(root, 'rev-parse', 'HEAD'), target);
  assert.equal(git(root, 'diff', '--name-only'), '');
  assert.equal(existsSync(path.join(root, '.git', 'MERGE_HEAD')), false);
  assert.equal(readFileSync(path.join(root, 'a.txt'), 'utf8'), 'target\n');
});

test('integration excludes commits already in the writer base but absent from the pinned target', async t => {
  const { root, baseCommit } = repo(t);
  git(root, 'switch', '-c', 'unreviewed');
  const unreviewed = commitChange(root, 'b.txt', 'unreviewed\n');
  git(root, 'switch', 'main');

  const prepared = await manageWorkspace(root,
    request(unreviewed, [{ id: 'first', writePaths: ['a.txt'] }]));
  assert.equal(prepared.reasonCode, 'PREPARED', JSON.stringify(prepared));
  const commit = commitChange(prepared.workspaces[0].root, 'a.txt', 'first\n');
  const result = await integrate(root, 'first', commit, baseCommit, true);
  assert.equal(result.reasonCode, 'TARGET_BASE_MISMATCH');
  assert.equal(git(root, 'rev-parse', 'HEAD'), baseCommit);
  assert.equal(readFileSync(path.join(root, 'b.txt'), 'utf8'), 'b\n');
});

test('exact history must satisfy both the workspace scope and the current task approval', async t => {
  const { root, baseCommit } = repo(t);
  const prepared = await manageWorkspace(root,
    request(baseCommit, [{ id: 'first', writePaths: ['a.txt', 'b.txt'] }]));
  assert.equal(prepared.reasonCode, 'PREPARED', JSON.stringify(prepared));
  const worktree = prepared.workspaces[0].root;
  commitChange(worktree, 'b.txt', 'changed outside task\n');
  commitChange(worktree, 'b.txt', 'b\n');
  const commit = commitChange(worktree, 'a.txt', 'first\n');

  const input = { action: 'integrate', id: 'first', approved: true, commit,
    targetBranch: 'main', targetCommit: baseCommit, approvedWritePaths: ['a.txt'] };
  assert.equal((await manageWorkspace(root, input)).reasonCode, 'WRITE_SCOPE_VIOLATION');
  assert.equal(git(root, 'rev-parse', 'HEAD'), baseCommit);
  assert.equal(readFileSync(path.join(root, 'a.txt'), 'utf8'), 'a\n');

  const allowed = await manageWorkspace(root, { ...input, approvedWritePaths: ['a.txt', 'b.txt'] });
  assert.equal(allowed.integrated, true);
  assert.equal(git(root, 'rev-parse', 'HEAD'), commit);
});

test('out-of-scope history, a stale source commit and ignored files cannot be silently accepted', async t => {
  const { root, baseCommit } = repo(t);
  const prepared = await manageWorkspace(root,
    request(baseCommit, [{ id: 'first', writePaths: ['a.txt'] }]));
  assert.equal(prepared.reasonCode, 'PREPARED', JSON.stringify(prepared));
  const { root: worktree } = prepared.workspaces[0];
  const commit = commitChange(worktree, 'a.txt', 'new\n');
  assert.equal((await integrate(root, 'first', commit, baseCommit)).integrated, true);
  mkdirSync(path.join(worktree, 'local-output'));
  const ignored = path.join(worktree, 'local-output', 'retained.txt');
  writeFileSync(ignored, 'retain');
  assert.equal((await cleanup(root, 'first', commit)).reasonCode, 'DIRTY_WORKSPACE');
  assert.equal(readFileSync(ignored, 'utf8'), 'retain');
  rmSync(ignored);

  commitChange(worktree, 'b.txt', 'outside\n');
  const tip = commitChange(worktree, 'b.txt', 'b\n');
  assert.equal((await integrate(root, 'first', commit, commit)).reasonCode, 'SOURCE_MOVED');
  assert.equal((await integrate(root, 'first', tip, commit)).reasonCode, 'WRITE_SCOPE_VIOLATION');
  assert.equal(git(root, 'rev-parse', 'HEAD'), commit);
});

test('an existing directory and externally created worktree are kept outside manager ownership', async t => {
  const { root, baseCommit } = repo(t);
  const reserved = path.join(root, '_work', 'team-workspaces', 'first');
  mkdirSync(reserved, { recursive: true });
  const sentinel = path.join(reserved, 'keep.txt');
  writeFileSync(sentinel, 'keep');
  const input = request(baseCommit, [{ id: 'first', writePaths: ['a.txt'] }]);
  assert.equal((await manageWorkspace(root, input)).reasonCode, 'WORKSPACE_EXISTS');
  assert.equal(readFileSync(sentinel, 'utf8'), 'keep');

  const external = path.join(root, '_work', 'team-workspaces', 'external');
  git(root, 'worktree', 'add', '-b', 'team/workspace/external', external, baseCommit);
  assert.equal((await cleanup(root, 'external', baseCommit)).reasonCode, 'WORKSPACE_NOT_OWNED');
  assert.equal(existsSync(external), true);
});


// Git can follow a target rename even though the source history touches only the approved file.
test('a clean merge cannot follow a rename outside the approved writer paths', async t => {
  const { root, baseCommit } = repo(t);
  const { workspaces: [writer] } = await manageWorkspace(root,
    request(baseCommit, [{ id: 'scoped', writePaths: ['a.txt'] }]));
  const commit = commitChange(writer.root, 'a.txt', 'changed\n');
  git(root, 'mv', 'a.txt', 'moved.txt');
  git(root, 'commit', '-m', 'rename on integration target');
  const target = git(root, 'rev-parse', 'HEAD');
  const result = await integrate(root, writer.id, commit, target, true);
  assert.equal(result.reasonCode, 'WRITE_SCOPE_VIOLATION');
  assert.equal(git(root, 'rev-parse', 'HEAD'), target);
  assert.equal(readFileSync(path.join(root, 'moved.txt'), 'utf8'), 'a\n');
});
