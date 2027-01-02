/** Local effects have their own Git/assignment identities. Never replay a disk mutation from SQLite. */
import { mkdirSync } from 'node:fs';
import path from 'node:path';
import { BoardError } from '../domain/errors.mjs';
import { inspectPath } from '../storage/paths.mjs';
import { protectArtifacts } from '../coordination/artifact-protection.mjs';
import { inFlight } from '../domain/dispatch-state.mjs';
import { consumableResult } from '../domain/graph.mjs';
import { currentExecutionEligibility } from '../domain/execution.mjs';
import { assignmentOutput, compositeId } from '../domain/identity.mjs';
import { verifyAssignedReads } from '../coordination/dispatch.mjs';
import { hasPendingHumanStep } from '../coordination/human-step.mjs';
import { verifyWorkspaceRoot } from '../storage/workspaces.mjs';
import { query, tokenHash } from '../coordination/service.mjs';

function check(ok, message, code = 'CONFLICT') {
  if (!ok) throw new BoardError(code, message);
}

// The path is minted on claim, never supplied by a worker. Provision only the four output types.
export function provisionOutput(tx, location, input) {
  const { task } = query(tx, 'show', input);
  const row = tx.assignments.get(input.assignmentId);
  check(row?.active && row.taskId === task.id && row.generation === input.generation &&
    row.generation === tx.board.generation && row.tokenHash === tokenHash(input.claimToken) &&
    [tx.board.leadId, row.workerId].includes(input.actorId), 'Current assignment required.', 'STALE_ASSIGNMENT');
  check(!tx.board.recoveryRequired && task.state === 'running' && task.inputValid && !task.needsReconcile &&
    task.taskRevision === input.taskRevision && task.inputRevision === row.boundTaskInputRevision &&
    !task.questionHold, 'Refresh the active assignment before provisioning output.');
  const worker = tx.workers.get(row.workerId);
  check(worker && !hasPendingHumanStep(tx.board, task), 'Assignment paused.');
  currentExecutionEligibility(tx, task, { worker, record: row, requireGrant: true, requireActive: true,
    grant: tx.grants.get(compositeId(task.id, worker.id)) });
  verifyAssignedReads(tx, task, row);
  const root = assignmentOutput(tx.board, row);
  const folders = ['logs', 'screenshots', 'artifacts', 'runtime'];
  const dirs = folders.map(name => inspectPath(path.join(location.projectRoot, root, name)));
  protectArtifacts({ ...location, allowAppend: false,
    destinations: [path.join(location.projectRoot, root, '.reserved')] });
  for (const dir of dirs) mkdirSync(dir, { recursive: true, mode: 0o700 });
  return { root, folders };
}

export function checkWorkspaceAction(tx, input) {
  check(input.generation === tx.board.generation && input.expectedRevision === tx.board.boardRevision &&
    !tx.board.recoveryRequired, 'Refresh Board authority and revision first.');
  if (input.action === 'plan') return;
  const registered = tx.board.workspaces;
  const retired = tx.board.retiredWorkspaceIds ?? [];
  if (input.action === 'prepare') {
    check(Array.isArray(input.writers) && input.writers.every(w =>
      typeof w?.id === 'string' && /^[a-z][a-z0-9-]{0,47}$/.test(w.id) &&
      !registered.some(r => r.id === w.id) && !retired.includes(w?.id)), 'Use fresh workspace IDs.');
    return;
  }
  check(input.writesStopped === true && input.processStopped === true, 'Confirm stopped writers and readers.');
  check(typeof input.id === 'string' && /^[a-z][a-z0-9-]{0,47}$/.test(input.id),
    'A managed workspace ID is required.', 'INVALID_INPUT');
  const root = path.join(tx.board.projectRoot, '_work', 'team-workspaces', input.id);
  const actual = verifyWorkspaceRoot(tx.board.projectRoot, root);
  const aliases = registered.filter(r => r.root === root || r.checkoutIdentity === actual.checkoutIdentity);
  if (input.action === 'cleanup') {
    check(retired.includes(input.id) && !aliases.length, 'Retire all physical aliases before cleanup.');
    return;
  }
  check(aliases.some(r => r.id === input.id && r.root === root), 'Register the exact prepared workspace.');
  const task = tx.tasks.get(input.taskId);
  check(task?.workspaceId === input.id && task.taskRevision === input.taskRevision &&
    ['submitted', 'closed'].includes(task.state) && task.scope.write.length && !task.verification &&
    !task.archived && !task.cleanupPending && !hasPendingHumanStep(tx.board, task) && consumableResult(tx, task),
  'Supply a current writer submission on the registered checkout.');
  const record = tx.submissions.list({ taskId: task.id }).find(row =>
    row.freezeValid && row.freezeRevision === task.freezeRevision && row.inputRevision === input.commit);
  check(record?.writesStopped && record.processStopped, 'Freeze this exact source commit first.');
  currentExecutionEligibility(tx, task, { record });
  const main = registered.find(r => r.id === 'main');
  const ids = new Set([...aliases, ...registered.filter(r =>
    r.root === main.root || r.checkoutIdentity === main.checkoutIdentity)].map(r => r.id));
  const held = new Set(tx.reservations.list({ active: true }).map(r => r.assignmentId));
  const occupied = tx.assignments.list().some(a => (a.active || held.has(a.id)) &&
    (!a.workspaceBindings?.length || a.workspaceBindings.some(w => ids.has(w.workspaceId))));
  const pending = (tx.board.dispatchAttempts ?? []).some(a => inFlight(a) &&
    (!a.selection || ids.has(a.selection.workspaceId) ||
      a.selection.requiredWorkspaces?.some(id => ids.has(id))));
  check(!occupied && !pending, 'Release related writers and reconcile pending dispatches first.');
  return integrationPaths(task, input.id);
}

// Equal relative names in different worktrees carry different grants. Never flatten them first.
export function integrationPaths(task, id) {
  const files = task.scope.write.filter(item => (item.workspaceId ?? task.workspaceId) === id)
    .map(item => item.path ?? item);
  check(files.length, 'This task has no approved writes on the source checkout.', 'UNAUTHORIZED');
  return files;
}
