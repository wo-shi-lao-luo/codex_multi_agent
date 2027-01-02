/** Bounded Git plumbing for preparation, exact commit integration, and owned checkout removal. */
import { spawnSync } from 'node:child_process';
import { closeSync, openSync, realpathSync, unlinkSync } from 'node:fs';
import path from 'node:path';
import { BoardError } from '../domain/errors.mjs';
import { inspectPath } from '../storage/paths.mjs';

const nullDevice = process.platform === 'win32' ? 'NUL' : '/dev/null';
const gitEnvironment = Object.fromEntries(Object.entries(process.env)
  .filter(([key]) => !key.toUpperCase().startsWith('GIT_')));
gitEnvironment.GIT_TERMINAL_PROMPT = '0';
const isolatedEnvironment = {
  ...gitEnvironment,
  GIT_CONFIG_GLOBAL: nullDevice,
  GIT_CONFIG_NOSYSTEM: '1',
  GIT_ATTR_NOSYSTEM: '1',
};

/**
 * Invoke Git without a shell, hooks or network fetches. Only fixed callers supply arguments.
 * Return stdout and the accepted exit code; Git's diagnostic text stays private.
 */
export function git(root, args, { allowed = [0], input, readUserConfig = false } = {}) {
  const result = spawnSync('git', [
    '--no-optional-locks', '--no-lazy-fetch', '--no-replace-objects',
    '-c', 'core.fsmonitor=false', '-c', 'core.hooksPath=' + nullDevice,
    '-c', 'core.attributesFile=' + nullDevice,
    '-c', 'protocol.allow=never', '-c', 'maintenance.auto=false', '-c', 'gc.auto=0',
    '-C', root, ...args,
  ], {
    env: readUserConfig ? gitEnvironment : isolatedEnvironment,
    encoding: 'utf8',
    timeout: 30000,
    maxBuffer: 8 * 1024 * 1024,
    windowsHide: true,
    input,
    stdio: [input === undefined ? 'ignore' : 'pipe', 'pipe', 'pipe'],
  });
  if (result.error || !allowed.includes(result.status)) {
    throw new BoardError('GIT_OPERATION_FAILED', 'Workspace Git command failed.', {
      operation: args.find(arg => !arg.startsWith('-') && !arg.startsWith('user.')),
      failure: result.error?.code ?? 'GIT_EXIT',
    });
  }
  return { output: result.stdout, status: result.status };
}

/** Read one Git-generated value, such as a full ref, full object ID, or absolute directory. */
export function gitValue(root, args) {
  return git(root, args).output.trimEnd();
}

/** Verify the caller named the actual checkout and block configured executable Git drivers. */
export function checkoutRoot(value) {
  const root = realpathSync.native(inspectPath(value));
  const actual = gitValue(root, ['rev-parse', '--show-toplevel']);
  if (realpathSync.native(inspectPath(actual)) !== root) {
    throw new BoardError('WORKSPACE_MISMATCH', 'Project root must be the Git checkout root.');
  }
  const drivers = git(root, ['config', '--name-only', '--get-regexp',
    '^(filter\\..*\\.(clean|smudge|process)|merge\\..*\\.driver)$'], { allowed: [0, 1] });
  if (drivers.status === 0) {
    throw new BoardError('GIT_DRIVER_UNSUPPORTED', 'Executable Git drivers require a separate path.');
  }
  return root;
}

/** Prevent simultaneous manager mutations on the same repository, including linked checkouts. */
export function withWorkspaceLock(root, operate) {
  const common = gitValue(root, ['rev-parse', '--path-format=absolute', '--git-common-dir']);
  const file = inspectPath(path.join(common, 'team-workspace-manager.lock'));
  let descriptor;
  try {
    descriptor = openSync(file, 'wx', 0o600);
  } catch (error) {
    if (error.code === 'EEXIST') {
      throw new BoardError('WORKSPACE_BUSY', 'Another workspace operation holds the lock.');
    }
    throw error;
  }

  try {
    return operate();
  } finally {
    closeSync(descriptor);
    unlinkSync(file);
  }
}

/** Inspect changed paths literally, optionally including ignored files that removal could delete. */
export function statusPaths(root, { ignored = false, paths = [] } = {}) {
  const entries = git(root, ['--literal-pathspecs', 'ls-files', '--stage', '-v', '-z',
    '--', ...paths]).output.split('\0');
  if (entries.some(entry => /^(?:[a-zS] |. 160000 )/.test(entry))) {
    throw new BoardError('GIT_INDEX_UNSUPPORTED', 'Workspace index hides files or uses submodules.');
  }
  const args = ['--literal-pathspecs', 'status', '--porcelain=v1', '-z', '--untracked-files=all',
    '--no-renames', '--ignore-submodules=all'];
  if (ignored) args.push('--ignored=matching');
  return git(root, [...args, '--', ...paths]).output.split('\0').filter(Boolean)
    .map(entry => entry.slice(3));
}

/** Verify plain local object IDs and ancestry without interpreting caller input as a revision. */
export function hasCommit(root, commit) {
  return git(root, ['rev-parse', '--verify', commit + '^{commit}'], { allowed: [0, 128] })
    .output.trimEnd() === commit;
}

/** Test Git's ancestry relation for already validated, locally available commit IDs. */
export function isAncestor(root, ancestor, descendant) {
  return git(root, ['merge-base', '--is-ancestor', ancestor, descendant],
    { allowed: [0, 1] }).status === 0;
}

/** Include each commit's changed paths, including changes subsequently reverted on the branch. */
export function historyPaths(root, base, tip) {
  const revisions = git(root, ['rev-list', base + '..' + tip]).output;
  if (!revisions) return [];
  return git(root, ['diff-tree', '--stdin', '--root', '-r', '-m', '--no-commit-id',
    '--name-only', '--no-renames', '-z'], { input: revisions }).output.split('\0').filter(Boolean);
}

/**
 * Produce a merge commit from a successful Git merge-tree preflight. Neither a conflict nor
 * a missing commit identity changes target files, target refs or the target index.
 */
export function prepareMerge(root, target, source) {
  const tree = git(root, ['merge-tree', '--write-tree', target, source], { allowed: [0, 1] });
  if (tree.status === 1) return null;
  const treeId = tree.output.trimEnd();
  // Read only the author identity keys from normal config. Drivers and hooks remain isolated.
  const identity = ['user.name', 'user.email'].flatMap(field => {
    const value = git(root, ['config', '--get', field],
      { allowed: [0, 1], readUserConfig: true }).output.trimEnd();
    return value ? ['-c', field + '=' + value] : [];
  });
  return gitValue(root, [...identity, 'commit-tree', treeId, '-p', target, '-p', source,
    '-m', 'Integrate managed workspace ' + source]);
}
