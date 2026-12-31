/** Retire only the Board registration. Git refs, checkouts and saved evidence remain untouched. */
import { BoardError } from '../domain/errors.mjs';
import { collectTaskWorkspaceIds } from '../domain/workspace-scope.mjs';
import { assertWorkspaceBinding, retireBinding } from '../storage/workspaces.mjs';
import { inFlight } from '../domain/dispatch-state.mjs';
import { preflightWorkspace } from './workspace-preflight.mjs';
import { hasPendingHumanStep } from './human-step.mjs';

/**
 * Find consumers whose declared inputs or accepted evidence reach the checkout.
 * An accepted task points to its checker, which can point back to the task's frozen submission.
 * Traverse consumers once from matching workspace references so that cycle cannot recur.
 */
function checkoutConsumers(tx, tasks, aliasIds) {
  const consumers = new Map();
  const addConsumer = (upstreamId, taskId) => {
    if (!consumers.has(upstreamId)) consumers.set(upstreamId, []);
    consumers.get(upstreamId).push(taskId);
  };
  for (const edge of tx.dependencies.list()) addConsumer(edge.dependsOnTaskId, edge.taskId);

  const affected = new Set();
  const targetsCheckout = binding => aliasIds.has(binding.workspaceId);
  for (const task of tasks) {
    const accepted = task.acceptedResult;
    const checks = accepted?.checkBindings ?? [];
    for (const check of checks) addConsumer(check.taskId, task.id);
    if (collectTaskWorkspaceIds(task).some(id => aliasIds.has(id)) ||
      accepted?.workspaceBindings?.some(targetsCheckout) ||
      checks.some(check => check.workspaceBindings?.some(targetsCheckout))) {
      affected.add(task.id);
    }
  }
  // A Set visits entries added during iteration and ignores already encountered tasks.
  for (const id of affected) {
    for (const taskId of consumers.get(id) ?? []) affected.add(taskId);
  }
  return affected;
}

/**
 * Retire one verified secondary binding after stop proof, dependency and clean checkout checks.
 * Return the remaining binding IDs and revisions that still require preserving the same root.
 */
export function retireWorkspace(tx, input) {
  const { workspaceId: id, expectedHead, expectedBranch, evidenceRefs } = input;
  if (!id || id === 'main' || input.writesStopped !== true || input.processStopped !== true ||
    !Array.isArray(evidenceRefs) || !evidenceRefs.length || evidenceRefs.length > 20 ||
    evidenceRefs.some(ref => typeof ref !== 'string' || !ref.trim() || ref.length > 512)) {
    throw new BoardError('INVALID_INPUT', 'A secondary workspace, stops and integration evidence are required.');
  }
  if (input.expectedRevision !== tx.board.boardRevision) {
    throw new BoardError('CONFLICT', 'Refresh the board before retiring a checkout.');
  }
  const workspace = assertWorkspaceBinding(tx, id);
  // A retained reference to this root is a reason to keep the checkout, even if it has drifted.
  const aliases = tx.board.workspaces.filter(item =>
    item.checkoutIdentity === workspace.checkoutIdentity || item.root === workspace.root);
  const aliasIds = new Set(aliases.map(item => item.id));
  const tasks = tx.tasks.list();
  const affected = checkoutConsumers(tx, tasks, aliasIds);
  for (const task of tasks) {
    if (!affected.has(task.id)) continue;
    if (!['closed', 'canceled'].includes(task.state) || task.cleanupPending ||
      task.questionHold || hasPendingHumanStep(tx.board, task) ||
      tx.assignments.list({ taskId: task.id, active: true }).length ||
      tx.reservations.list({ taskId: task.id, active: true }).length) {
      throw new BoardError('CONFLICT', 'Work, a decision or resources still depend on this checkout.');
    }
  }
  // Amending a task does not move its prior assignment or release its frozen reservations.
  const holders = new Set(tx.reservations.list({ active: true }).map(row => row.assignmentId));
  const occupied = tx.assignments.list().some(row =>
    (row.active || holders.has(row.id)) &&
    (row.workspaceBindings?.some(binding => aliasIds.has(binding.workspaceId)) ||
      row.inputBindings?.some(binding => affected.has(binding.taskId))));
  if (occupied) throw new BoardError('CONFLICT', 'An allocation still depends on this checkout.');

  const pending = (tx.board.dispatchAttempts ?? []).some(row => inFlight(row) &&
    (!row.taskId || affected.has(row.taskId) || aliasIds.has(row.selection?.workspaceId) ||
      row.selection?.requiredWorkspaces?.some(workspaceId => aliasIds.has(workspaceId))));
  if (pending) throw new BoardError('CONFLICT', 'Reconcile the outstanding host dispatch first.');
  const check = preflightWorkspace(workspace.root, { expectedHead, expectedBranch, required: [] });
  if (!check.ready) throw new BoardError('CONFLICT', 'Checkout preflight failed.', check);
  const retainedBindings = aliases.filter(item => item.id !== id)
    .sort((a, b) => a.id.localeCompare(b.id))
    .map(item => ({ workspaceId: item.id, workspaceRevision: item.revision }));
  retireBinding(tx, id);
  tx.audit('workspace-retired', {
    workspace, expectedHead, expectedBranch, evidenceRefs, retainedBindings, actorId: input.actorId,
  });
  return { retired: id, checkoutRemoved: false, retainedBindings };
}
