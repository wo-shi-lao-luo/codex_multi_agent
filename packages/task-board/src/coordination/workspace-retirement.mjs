/** Retire only the Board registration. Git refs, checkouts and saved evidence remain untouched. */
import { BoardError } from '../domain/errors.mjs';
import { collectTaskWorkspaceIds } from '../domain/workspace-scope.mjs';
import { assertWorkspaceBinding, retireBinding } from '../storage/workspaces.mjs';
import { inFlight } from '../domain/dispatch-state.mjs';
import { preflightWorkspace } from './workspace-preflight.mjs';
import { hasPendingHumanStep } from './human-step.mjs';

/** This explicit operation keeps a closed branch from disappearing underneath a dependent task. */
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
  if (tx.board.workspaces.some(item => item.id !== id &&
    item.checkoutIdentity === workspace.checkoutIdentity)) {
    throw new BoardError('CONFLICT', 'Another binding still references this checkout.');
  }
  const affected = new Set();
  for (const task of tx.tasks.list()) {
    if (!collectTaskWorkspaceIds(task, tx).includes(id)) continue;
    affected.add(task.id);
    if (!['closed', 'canceled'].includes(task.state) || task.cleanupPending ||
      task.questionHold || hasPendingHumanStep(tx.board, task) ||
      tx.assignments.list({ taskId: task.id, active: true }).length ||
      tx.reservations.list({ taskId: task.id, active: true }).length) {
      throw new BoardError('CONFLICT', 'Work, a decision or resources still depend on this checkout.');
    }
  }
  const pending = (tx.board.dispatchAttempts ?? []).some(row => inFlight(row) &&
    (!row.taskId || affected.has(row.taskId)));
  if (pending) throw new BoardError('CONFLICT', 'Reconcile the outstanding host dispatch first.');
  const check = preflightWorkspace(workspace.root, { expectedHead, expectedBranch, required: [] });
  if (!check.ready) throw new BoardError('CONFLICT', 'Checkout preflight failed.', check);
  retireBinding(tx, id);
  tx.audit('workspace-retired', { workspace, expectedHead, expectedBranch, evidenceRefs, actorId: input.actorId });
  return { retired: id, checkoutRemoved: false };
}
