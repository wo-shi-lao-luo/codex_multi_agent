/** Manage explicitly approved, repository-local Git worktrees for scoped writers. */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { BoardError } from '../domain/errors.mjs';
import { normalizeScope } from '../domain/workspace-scope.mjs';
import { inspectPath } from '../storage/paths.mjs';
import { initializeMainWorkspace, verifyWorkspaceRoot } from '../storage/workspaces.mjs';
import {
  checkoutRoot, git, gitValue, hasCommit, historyPaths, isAncestor, prepareMerge,
  statusPaths, withWorkspaceLock,
} from './workspace-git.mjs';

const directory = '_work/team-workspaces';
const receiptName = 'team-workspace.json';
const fallbackModes = ['serial', 'proposal', 'shared'];
const actions = ['plan', 'prepare', 'integrate', 'cleanup'];

function requireInput(condition, message) {
  if (!condition) throw new BoardError('INVALID_INPUT', message);
}

function isSlug(value) {
  return typeof value === 'string' && /^[a-z][a-z0-9-]{0,47}$/.test(value)
    && !/^(aux|con|nul|prn|com[1-9]|lpt[1-9])$/.test(value);
}

function commitId(value) {
  requireInput(typeof value === 'string' && /^(?:[a-f0-9]{40}|[a-f0-9]{64})$/i.test(value),
    'A full Git commit ID is required.');
  return value.toLowerCase();
}

function values(input, name) {
  const list = input ?? [];
  requireInput(Array.isArray(list) && list.length <= 64, 'Invalid ' + name + ' list.');
  return list;
}

function pathKey(file) {
  return process.platform === 'win32' ? file.toLowerCase() : file;
}

function contains(container, file) {
  const parent = pathKey(container);
  const child = pathKey(file);
  return child === parent || child.startsWith(parent + '/');
}

function overlaps(left, right) {
  return contains(left, right) || contains(right, left);
}

function workspaceLocation(root, id) {
  requireInput(isSlug(id) && id !== 'main', 'Invalid managed workspace ID.');
  return {
    id,
    root: inspectPath(path.join(root, directory, id)),
    branch: 'team/workspace/' + id,
  };
}

function declaredPath(root, value) {
  const file = normalizeScope(root, value);
  requireInput(file.length <= 1024 && !overlaps(file, directory)
    && !/^_work\/(team|task-board)(?:\/|$)/i.test(file)
    && !file.split('/').some(part => part.toLowerCase() === '.git'),
  'Invalid workspace declaration path.');
  return file;
}

function runtimeResources(root, workspace, input = {}) {
  requireInput(input && typeof input === 'object' && !Array.isArray(input),
    'Invalid workspace runtime resources.');
  const names = values(input.directories, 'runtime directory');
  const ports = values(input.ports, 'dynamic port');
  const locations = ['build', 'cache', 'database'].filter(name => Object.hasOwn(input, name));
  requireInput([...names, ...ports, ...locations.map(name => input[name])].every(isSlug),
    'Runtime resources require plain names.');
  requireInput(new Set(names).size === names.length && new Set(ports).size === ports.length,
    'Runtime resource names must be unique within each list.');
  const assets = values(input.assets, 'runtime asset').map(value => declaredPath(root, value));
  requireInput(!assets.some(file => file.split('/').some(part =>
    /^\.env(?:\.|$)|^(?:credentials?|secrets?|id_[a-z0-9]+)(?:\.|$)|\.(?:key|pem|pfx|p12)$/i
      .test(part))), 'Credential paths cannot be declared as runtime assets.');

  const runtimeRoot = inspectPath(path.join(root, directory, '.runtime', workspace.id));
  return {
    assets,
    runtimeRoot,
    directories: Object.fromEntries(names.map(name => [name, path.join(runtimeRoot, 'dirs', name)])),
    ...Object.fromEntries(locations.map(name => [name, path.join(runtimeRoot, name, input[name])])),
    // Port 0 is a binding instruction for the service. No probe socket or port reservation is held.
    ports: Object.fromEntries(ports.map(name => [name, 0])),
  };
}

function plannedWriter(root, writer, baseCommit) {
  requireInput(writer && typeof writer === 'object' && !Array.isArray(writer),
    'Invalid workspace writer.');
  const workspace = workspaceLocation(root, writer.id);
  const writePaths = values(writer.writePaths, 'write path').map(value => declaredPath(root, value));
  requireInput(writePaths.length > 0, 'Each writer needs at least one write path.');
  const resources = runtimeResources(root, workspace, writer.resources);
  const requiredInputs = [...new Set([
    ...values(writer.requiredInputs, 'required input').map(value => declaredPath(root, value)),
    ...resources.assets,
  ])];
  return { ...workspace, baseCommit, writePaths, requiredInputs, resources };
}

function targetRef(root, targetBranch) {
  requireInput(typeof targetBranch === 'string' && targetBranch.length <= 255
    && !targetBranch.startsWith('team/workspace/'), 'A named integration target is required.');
  const ref = 'refs/heads/' + targetBranch;
  requireInput(targetBranch.length > 0
    && git(root, ['check-ref-format', ref], { allowed: [0, 1] }).status === 0,
  'Invalid integration target branch.');
  return ref;
}

function currentBranch(root) {
  return git(root, ['symbolic-ref', '--quiet', 'HEAD'], { allowed: [0, 1] }).output.trimEnd();
}

function currentCommit(root) {
  return gitValue(root, ['rev-parse', '--verify', 'HEAD^{commit}']);
}

function refExists(root, ref) {
  return git(root, ['show-ref', '--verify', '--quiet', ref], { allowed: [0, 1] }).status === 0;
}

function pinnedEntry(root, commit, file) {
  const result = git(root, ['--literal-pathspecs', 'ls-tree', '-z', commit, '--', file]).output;
  return /^(?:100644 blob |100755 blob |040000 tree )/.test(result);
}

/** Required runtime inputs must be materializable from Git without an external filter. */
function hasFilteredInput(root, commit, inputs) {
  if (!inputs.length) return false;
  const files = git(root, ['--literal-pathspecs', 'ls-tree', '-r', '--name-only', '-z',
    commit, '--', ...inputs]).output;
  const attributes = git(root, ['check-attr', '--source=' + commit, '--stdin', '-z', 'filter'],
    { input: files }).output.split('\0');
  return attributes.some((value, index) => index % 3 === 2
    && value !== 'unspecified' && value !== 'unset');
}

function useFallback(input, reasonCode, details = {}) {
  return { action: input.action, mode: input.fallbackMode ?? 'serial', reasonCode,
    workspaces: [], ...details };
}

/** Probe the planned cohort before changing any refs, worktrees or runtime directories. */
function plan(root, input) {
  const baseCommit = commitId(input.baseCommit);
  const writers = values(input.writers, 'writer');
  requireInput(writers.length > 0 && writers.length <= 16, 'One to sixteen writers are required.');
  const workspaces = writers.map(writer => plannedWriter(root, writer, baseCommit));
  requireInput(new Set(workspaces.map(row => row.id)).size === workspaces.length,
    'Managed workspace IDs must be unique.');

  if (!input.hostSupported) return useFallback(input, 'HOST_UNSUPPORTED');
  if (!input.approved) return useFallback(input, 'APPROVAL_REQUIRED');
  if (!hasCommit(root, baseCommit)) return useFallback(input, 'BASE_UNAVAILABLE');
  const reserved = git(root, ['ls-tree', '-z', baseCommit, '--', directory]).output;
  if (reserved) return useFallback(input, 'MANAGED_PATH_TRACKED');

  for (const [index, writer] of workspaces.entries()) {
    const others = workspaces.slice(index + 1);
    if (others.some(other => other.writePaths.some(right =>
      writer.writePaths.some(left => overlaps(left, right))))) {
      return useFallback(input, 'WRITER_SCOPE_OVERLAP');
    }
    if (existsSync(writer.root) || existsSync(writer.resources.runtimeRoot)
        || refExists(root, 'refs/heads/' + writer.branch)) {
      return useFallback(input, 'WORKSPACE_EXISTS', { workspaceId: writer.id });
    }
    if (writer.requiredInputs.some(file => !pinnedEntry(root, baseCommit, file))) {
      return useFallback(input, 'BASE_INPUT_MISSING', { workspaceId: writer.id });
    }
    if (hasFilteredInput(root, baseCommit, writer.requiredInputs)) {
      return useFallback(input, 'BASE_INPUT_FILTERED', { workspaceId: writer.id });
    }
    const relevant = [...writer.writePaths, ...writer.requiredInputs];
    if (statusPaths(root, { ignored: true, paths: relevant }).length) {
      return useFallback(input, 'DIRTY_REQUIRED_INPUT', { workspaceId: writer.id });
    }
  }
  return { action: input.action, mode: 'isolated', reasonCode: 'PLANNED', workspaces };
}

/** Store ownership in Git's linked checkout administrative directory, outside the working tree. */
function ownershipPath(root) {
  return inspectPath(path.join(gitValue(root, ['rev-parse', '--absolute-git-dir']), receiptName));
}

function createWorkspace(root, workspace) {
  mkdirSync(path.dirname(workspace.root), { recursive: true });
  git(root, ['worktree', 'add', '-b', workspace.branch, '--', workspace.root, workspace.baseCommit]);
  const identity = verifyWorkspaceRoot(root, workspace.root);
  const receipt = { id: workspace.id, baseCommit: workspace.baseCommit, writePaths: workspace.writePaths,
    checkoutIdentity: identity.checkoutIdentity };
  writeFileSync(ownershipPath(workspace.root), JSON.stringify(receipt), { flag: 'wx', mode: 0o600 });

  const resources = workspace.resources;
  const locations = [...Object.values(resources.directories), resources.build, resources.cache,
    resources.database && path.dirname(resources.database)].filter(Boolean);
  mkdirSync(path.dirname(resources.runtimeRoot), { recursive: true });
  mkdirSync(resources.runtimeRoot);
  for (const location of locations) mkdirSync(inspectPath(location), { recursive: true });
  const assets = resources.assets.map(asset => inspectPath(path.join(workspace.root, asset)));
  if (assets.some(asset => !existsSync(asset))) {
    throw new BoardError('ASSET_UNAVAILABLE', 'An isolated runtime asset is missing.');
  }
  return { ...workspace, resources: { ...resources, assets }, identity };
}

function prepare(root, input) {
  const planned = plan(root, input);
  if (planned.mode !== 'isolated') return planned;
  const created = [];
  for (const workspace of planned.workspaces) {
    try {
      created.push(createWorkspace(root, workspace));
    } catch (error) {
      // Retain both completed and ambiguous effects for reconciliation. A failed Git command
      // or permission check cannot establish that nothing was created or that removal is safe.
      return { ...planned, reasonCode: 'PREPARE_INCOMPLETE', workspaces: created,
        pendingWorkspace: workspace, operation: error.details?.operation ?? 'prepare',
        causeCode: error.code ?? 'WORKSPACE_UNAVAILABLE' };
    }
  }
  return { ...planned, reasonCode: 'PREPARED', workspaces: created };
}

function operationResult(input, reasonCode, details = {}) {
  const field = input.action === 'cleanup' ? 'removed' : 'integrated';
  return { action: input.action, reasonCode, [field]: false, ...details };
}

/** Recheck physical identity, branch, exact tip and writer scope before any lifecycle mutation. */
function ownedWorkspace(root, input, commit) {
  const workspace = workspaceLocation(root, input.id);
  let receipt;
  let identity;
  try {
    identity = verifyWorkspaceRoot(root, workspace.root);
    receipt = JSON.parse(readFileSync(ownershipPath(workspace.root), 'utf8'));
  } catch {
    return { reasonCode: 'WORKSPACE_NOT_OWNED' };
  }
  if (receipt?.id !== input.id || receipt.checkoutIdentity !== identity.checkoutIdentity) {
    return { reasonCode: 'WORKSPACE_NOT_OWNED' };
  }
  if (currentBranch(workspace.root) !== 'refs/heads/' + workspace.branch
      || currentCommit(workspace.root) !== commit) {
    return { reasonCode: 'SOURCE_MOVED' };
  }
  if (statusPaths(workspace.root, { ignored: input.action === 'cleanup' }).length
      || activeGitOperation(workspace.root)) {
    return { reasonCode: 'DIRTY_WORKSPACE' };
  }

  const baseCommit = commitId(receipt.baseCommit);
  if (!isAncestor(root, baseCommit, commit)) {
    return { reasonCode: 'SOURCE_BASE_MISMATCH' };
  }
  const scopes = [values(receipt.writePaths, 'receipt write path')];
  if (Object.hasOwn(input, 'approvedWritePaths')) {
    requireInput(Array.isArray(input.approvedWritePaths), 'Invalid approved write path list.');
    scopes.push(input.approvedWritePaths);
  }
  const normalizedScopes = scopes.map(scope =>
    scope.map(value => declaredPath(workspace.root, value)));
  // A path must belong to both scopes. Approval on the worktree does not extend the current task.
  const changed = historyPaths(root, baseCommit, commit);
  const permits = files => normalizedScopes.every(scope =>
    files.every(file => scope.some(candidate => contains(candidate, file))));
  if (!permits(changed)) return { reasonCode: 'WRITE_SCOPE_VIOLATION' };
  return { workspace, baseCommit, permits };
}

/** A clean status alone does not exclude an in-progress merge, rebase, or sequencer. */
function activeGitOperation(root) {
  const metadata = gitValue(root, ['rev-parse', '--absolute-git-dir']);
  const markers = ['MERGE_HEAD', 'CHERRY_PICK_HEAD', 'REVERT_HEAD', 'rebase-merge',
    'rebase-apply', 'sequencer', 'BISECT_START'];
  return markers.some(name => existsSync(path.join(metadata, name)));
}

function targetStatus(root, ref, target, commit) {
  if (currentBranch(root) !== ref) return 'TARGET_BRANCH_MISMATCH';
  if (currentCommit(root) !== target) return 'TARGET_MOVED';
  const managedInIndex = git(root, ['ls-files', '-z', '--', directory]).output;
  if (managedInIndex || git(root, ['ls-tree', '-z', commit, '--', directory]).output) {
    return 'MANAGED_PATH_TRACKED';
  }
  if (statusPaths(root).some(file => !contains(directory, file.replace(/\/$/, '')))
      || activeGitOperation(root)) {
    return 'DIRTY_TARGET';
  }
  return null;
}

/** Merge only into the checked-out, explicitly pinned named target. */
function integrate(root, input, { workspace, baseCommit }, commit, ref) {
  const target = commitId(input.targetCommit);
  const problem = targetStatus(root, ref, target, commit);
  if (problem) return operationResult(input, problem);
  // Only commits after the recorded base were scope-checked. The target must already
  // contain the base so neither a fast-forward nor a merge imports unchecked history.
  if (!isAncestor(root, baseCommit, target)) return operationResult(input, 'TARGET_BASE_MISMATCH');
  if (isAncestor(root, commit, target)) {
    return operationResult(input, 'ALREADY_INTEGRATED', { integrated: true, resultCommit: target });
  }

  let resultCommit = commit;
  if (!isAncestor(root, target, commit)) {
    if (input.allowMerge !== true) return operationResult(input, 'MERGE_APPROVAL_REQUIRED');
    resultCommit = prepareMerge(root, target, commit);
    if (!resultCommit) return operationResult(input, 'MERGE_CONFLICT');
  }

  // Recheck after preflight. Applying only a fast-forward keeps Git's overwrite protection
  // for ignored files and avoids entering a conflicted working-tree merge.
  const changed = targetStatus(root, ref, target, resultCommit);
  if (changed) return operationResult(input, changed);
  const source = ownedWorkspace(root, input, commit);
  if (source.reasonCode) return operationResult(input, source.reasonCode);
  if (source.baseCommit !== baseCommit) return operationResult(input, 'SOURCE_BASE_MISMATCH');
  // A clean Git merge can redirect changes through a target-side rename. Check the
  // effective destination against both grants before touching the index or target ref.
  const destinations = git(root, ['diff', '--no-ext-diff', '--name-only', '--no-renames', '-z',
    target, resultCommit, '--']).output.split('\0').filter(Boolean);
  if (!source.permits(destinations)) return operationResult(input, 'WRITE_SCOPE_VIOLATION');
  git(root, ['merge', '--ff-only', '--no-overwrite-ignore', '--', resultCommit]);
  if (currentBranch(root) !== ref || currentCommit(root) !== resultCommit) {
    return operationResult(input, 'INTEGRATION_RECONCILIATION_REQUIRED');
  }
  return operationResult(input, 'INTEGRATED', { integrated: true, resultCommit,
    workspaceId: workspace.id });
}

function cleanup(root, input, workspace, commit, ref) {
  if (!refExists(root, ref)) return operationResult(input, 'TARGET_BRANCH_MISSING');
  const tip = gitValue(root, ['rev-parse', '--verify', ref + '^{commit}']);
  if (!isAncestor(root, commit, tip)) return operationResult(input, 'COMMIT_NOT_INTEGRATED');

  // Never force removal or delete the branch. The runtime directory is outside the checkout
  // so retained evidence and mutable local outputs cannot be removed by this command.
  git(root, ['worktree', 'remove', '--', workspace.root]);
  if (existsSync(workspace.root)) return operationResult(input, 'CLEANUP_RECONCILIATION_REQUIRED');
  return operationResult(input, 'REMOVED', { removed: true, workspaceId: workspace.id,
    retainedRuntimeRoot: path.join(root, directory, '.runtime', workspace.id),
    retainedBranch: workspace.branch });
}

function lifecycle(root, input) {
  const commit = commitId(input.commit);
  const ref = targetRef(root, input.targetBranch);
  const source = ownedWorkspace(root, input, commit);
  if (source.reasonCode) return operationResult(input, source.reasonCode);
  if (input.action === 'cleanup') return cleanup(root, input, source.workspace, commit, ref);
  return integrate(root, input, source, commit, ref);
}

/**
 * Plan or prepare writer checkouts, integrate a full source commit, or remove a clean integrated
 * managed checkout. Integration may be restricted further by the caller's approvedWritePaths.
 * This synchronous local operation trusts the caller's host and approval flags;
 * it does not dispatch actors or bind the Board. Logical blockers return reason codes, malformed
 * inputs throw INVALID_INPUT. Runtime directories, feature refs and partial effects are retained.
 */
export function manageWorkspace(projectRoot, input) {
  requireInput(input && typeof input === 'object' && actions.includes(input.action),
    'Invalid workspace action.');
  const planning = input.action === 'plan' || input.action === 'prepare';
  if (planning) {
    requireInput(typeof input.hostSupported === 'boolean'
      && (input.fallbackMode === undefined || fallbackModes.includes(input.fallbackMode)),
    'A host capability flag and a supported fallback mode are required.');
  }
  requireInput(typeof input.approved === 'boolean', 'An explicit approval flag is required.');
  if (!planning && !input.approved) return operationResult(input, 'APPROVAL_REQUIRED');
  try {
    const root = checkoutRoot(projectRoot);
    initializeMainWorkspace(root);
    if (input.action === 'plan') return plan(root, input);
    if (planning && (!input.approved || !input.hostSupported)) return plan(root, input);
    return withWorkspaceLock(root, () => planning ? prepare(root, input) : lifecycle(root, input));
  } catch (error) {
    if (error.code === 'INVALID_INPUT' || error.code === 'UNSAFE_PATH') throw error;
    const code = error.code ?? 'WORKSPACE_UNAVAILABLE';
    const details = error.details ?? {};
    return planning ? useFallback(input, code, details) : operationResult(input, code, details);
  }
}
