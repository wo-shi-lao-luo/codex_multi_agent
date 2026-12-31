/** Exercise preflight against real linked worktrees and disposable runtime assets. */
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { sourcePath } from './helpers.mjs';
import { preflightWorkspace } from '../../packages/task-board/src/coordination/workspace-preflight.mjs';

function fixture(t, checkoutMode = 'false') {
  const parent = sourcePath('_work/task-board/test-fixtures');
  fs.mkdirSync(parent, { recursive: true });
  const project = fs.mkdtempSync(path.join(parent, 'preflight-'));
  t.after(() => fs.rmSync(project, { recursive: true, force: true }));
  const main = path.join(project, 'main');
  const root = path.join(project, 'checkout');
  fs.mkdirSync(main);
  const env = Object.fromEntries(Object.entries(process.env)
    .filter(([key]) => !key.toUpperCase().startsWith('GIT_')));
  env.GIT_CONFIG_NOSYSTEM = '1';
  env.GIT_CONFIG_GLOBAL = process.platform === 'win32' ? 'NUL' : '/dev/null';
  const git = (args, cwd = main) => execFileSync('git', ['-C', cwd, ...args], {
    encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], env,
  }).trimEnd();
  git(['init', '--initial-branch=main']);
  git(['config', 'user.name', 'Preflight Fixture']);
  git(['config', 'user.email', 'preflight@example.invalid']);
  const write = (cwd, relative, contents) => {
    const target = path.join(cwd, relative);
    fs.mkdirSync(path.dirname(target), { recursive: true });
    fs.writeFileSync(target, contents);
  };
  write(main, 'Demo/readme.txt', 'Demo\n');
  write(main, 'skills/product/SKILL.md', 'Product Skill\n');
  git(['add', '--', 'Demo', 'skills']);
  git(['commit', '-m', 'Add runtime assets']);
  git(['-c', 'core.autocrlf=' + checkoutMode, 'worktree', 'add', '-b', 'fixture/run', root]);
  return {
    root, git, write,
    request: {
      expectedHead: git(['rev-parse', 'HEAD']),
      expectedBranch: 'fixture/run',
      required: [
        { path: 'Demo', kind: 'directory' },
        { path: 'skills/product/SKILL.md', kind: 'file' },
      ],
    },
  };
}

// Check named and detached pins against Git; only the matching branch form is ready.
test('clean linked worktree matches a branch and an explicitly detached checkout matches null', t => {
  const f = fixture(t);
  assert.deepEqual(preflightWorkspace(f.root, f.request), { ready: true, problems: [] });
  f.git(['switch', '--detach'], f.root);
  assert.deepEqual(preflightWorkspace(f.root, { ...f.request, expectedBranch: null }),
    { ready: true, problems: [] });
  assert.deepEqual(preflightWorkspace(f.root, f.request), {
    ready: false, problems: [{ code: 'BRANCH_MISMATCH' }],
  });
});

// Supply two wrong pins; the blockers show their kinds without revealing ref names.
test('wrong HEAD and branch block without echoing ref names', t => {
  const f = fixture(t);
  const request = {
    ...f.request, expectedHead: 'c'.repeat(40), expectedBranch: 'fixture/other',
  };
  assert.deepEqual(preflightWorkspace(f.root, request), {
    ready: false, problems: [{ code: 'HEAD_MISMATCH' }, { code: 'BRANCH_MISMATCH' }],
  });
});

// Vary the Git dirtiness source; all three changes block without exposing paths.
test('tracked edits, staged edits and untracked files block without echoing paths', t => {
  const f = fixture(t);
  const dirty = { ready: false, problems: [{ code: 'DIRTY_WORKTREE' }] };
  f.write(f.root, 'Demo/readme.txt', 'Changed\n');
  assert.deepEqual(preflightWorkspace(f.root, f.request), dirty);
  f.git(['add', '--', 'Demo/readme.txt'], f.root);
  assert.deepEqual(preflightWorkspace(f.root, f.request), dirty);
  f.git(['restore', '--staged', '--worktree', '--', 'Demo/readme.txt'], f.root);
  f.git(['config', 'status.showUntrackedFiles', 'no'], f.root);
  f.write(f.root, 'private-generated-output.txt', 'Do not echo me\n');
  assert.deepEqual(preflightWorkspace(f.root, f.request), dirty);
});

// Honor the user's Git newline mode without letting their filters run or hiding a real edit.
test('global CRLF normalization accepts a clean checkout and still rejects changed content', t => {
  const f = fixture(t, 'true');
  const home = path.dirname(f.root);
  const saved = process.env.HOME;
  process.env.HOME = home;
  t.after(() => {
    if (saved === undefined) delete process.env.HOME;
    else process.env.HOME = saved;
  });
  f.write(home, '.gitconfig', '[core]\n\tautocrlf = true\n[filter "skip"]\n\tclean = exit 1\n');
  fs.utimesSync(path.join(f.root, 'Demo/readme.txt'), 1000, 1000);
  assert.deepEqual(preflightWorkspace(f.root, f.request), { ready: true, problems: [] });
  const dirty = { ready: false, problems: [{ code: 'DIRTY_WORKTREE' }] };
  f.write(home, '.gitconfig', '[core]\n\tautocrlf = false\n');
  assert.deepEqual(preflightWorkspace(f.root, f.request), dirty);
  f.write(home, '.gitconfig', '[core]\n\tautocrlf = true\n');
  f.write(f.root, 'Demo/readme.txt', 'Edited\r\n');
  assert.deepEqual(preflightWorkspace(f.root, f.request), dirty);
});

// Declare missing and wrong-kind assets; the response locates them by request index.
test('runtime asset absence and type mismatch are reported by index', t => {
  const f = fixture(t);
  const required = [
    { path: 'Demo/missing', kind: 'directory' },
    { path: 'skills/missing/SKILL.md', kind: 'file' },
    { path: 'Demo/readme.txt', kind: 'directory' },
    { path: 'Demo/readme.txt/nested', kind: 'file' },
  ];
  assert.deepEqual(preflightWorkspace(f.root, { ...f.request, required }), {
    ready: false,
    problems: [
      { code: 'ASSET_MISSING', index: 0 },
      { code: 'ASSET_MISSING', index: 1 },
      { code: 'ASSET_TYPE_MISMATCH', index: 2 },
      { code: 'ASSET_MISSING', index: 3 },
    ],
  });
});

// Exercise invalid declarations; expect a stable invalid-input code.
test('rejects malformed requests and unsafe paths without echoing the input', t => {
  const f = fixture(t);
  for (const asset of ['../outside', 'Demo/../skills', 'D:/root', 'C:drive-relative',
    '/root', 'Demo\\readme.txt', '.git/config', 'Demo/.ENV.production', '.agents/skills',
    'demo//readme', 'Demo/NUL.txt']) {
    const required = [{ path: asset, kind: 'file' }];
    assert.throws(() => preflightWorkspace(f.root, { ...f.request, required }),
      { code: 'INVALID_INPUT' });
  }
  for (const changes of [{ expectedHead: 'abc123' }, { expectedBranch: 'fixture//run' },
    { expectedHead: 'f'.repeat(39) + '\n' }, { expectedBranch: '-' }, { expectedBranch: undefined }, { unknown: true },
    { required: [{ path: 'Demo', kind: 'socket' }] },
    { required: Array(65).fill(f.request.required[0]) }, { required: Array(1) }]) {
    assert.throws(() => preflightWorkspace(f.root, { ...f.request, ...changes }),
      { code: 'INVALID_INPUT' });
  }
});

// Put a real link in a path component; preflight must reject the declaration.
test('rejects a directory link in a runtime asset path', t => {
  const f = fixture(t);
  const link = path.join(f.root, 'linked');
  try {
    fs.symlinkSync(path.join(f.root, 'Demo'), link, process.platform === 'win32' ? 'junction' : 'dir');
  } catch (error) {
    if (!['EPERM', 'EACCES'].includes(error.code)) throw error;
    t.skip('Host does not permit creation of fixture directory links.');
    return;
  }
  assert.throws(() => preflightWorkspace(f.root, {
    ...f.request, required: [{ path: 'linked/readme.txt', kind: 'file' }],
  }), { code: 'INVALID_INPUT' });
});

// Use unsafe Git configuration and hidden index state; both must block clean verification.
test('executable clean filters and index flags that hide changes block the probe', t => {
  const f = fixture(t);
  const blocked = { ready: false, problems: [{ code: 'GIT_UNAVAILABLE' }] };
  f.git(['config', 'filter.fixture.clean', 'exit 1'], f.root);
  assert.deepEqual(preflightWorkspace(f.root, f.request), blocked);
  f.git(['config', '--unset', 'filter.fixture.clean'], f.root);
  f.git(['update-index', '--assume-unchanged', 'Demo/readme.txt'], f.root);
  assert.deepEqual(preflightWorkspace(f.root, f.request), blocked);
});

// Point inherited Git at a different index; preflight must use the real one without rewriting it.
test('Git environment overrides cannot retarget the probe and its index remains unchanged', t => {
  const f = fixture(t);
  const index = path.resolve(f.root, f.git(['rev-parse', '--git-path', 'index'], f.root));
  const before = fs.readFileSync(index);
  const inherited = process.env.GIT_INDEX_FILE;
  process.env.GIT_INDEX_FILE = path.join(f.root, 'missing-index');
  try {
    assert.deepEqual(preflightWorkspace(f.root, f.request), { ready: true, problems: [] });
    assert.deepEqual(fs.readFileSync(index), before);
    assert.equal(fs.existsSync(process.env.GIT_INDEX_FILE), false);
  } finally {
    if (inherited === undefined) delete process.env.GIT_INDEX_FILE;
    else process.env.GIT_INDEX_FILE = inherited;
  }
});
