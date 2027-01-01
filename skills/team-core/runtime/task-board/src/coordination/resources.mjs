/** Shared reservation predicates for read-only planning and transactional claims. */
import path from 'node:path';
import { inFlight } from '../domain/dispatch-state.mjs';
import { assertWorkspaceBinding } from '../storage/workspaces.mjs';
import { BoardError } from '../domain/errors.mjs';
import { canonicalPhysicalPathKey, normalizeScope, normalizeWorkspaceScope,
  scopeResourceKey } from '../domain/workspace-scope.mjs';

function overlaps(a, b) {
  if (process.platform === 'win32') {
    a = a.toLowerCase();
    b = b.toLowerCase();
  }
  return a === b || a.startsWith(`${b}/`) || b.startsWith(`${a}/`);
}

/** Compare every canonical path and logical resource, not just the first file. */
export function resourcesConflict(requested, held) {
  return requested.some(a => held.some(b => a.taskId !== b.taskId && a.kind === b.kind &&
    (a.mode === 'exclusive' || b.mode === 'exclusive') &&
    (a.kind === 'path' ? overlaps(a.key, b.key) : a.key === b.key)));
}

// Consent belongs to both original allocations. Shared files and logical destinations stay exclusive.
function targetConflict(left, right, sameCheckout, a, b) {
  return overlaps(a, b) || (sameCheckout &&
    !(left.sharedCheckoutWrites === true && right?.sharedCheckoutWrites === true));
}

/** A separate checkout isolates bytes, but never assigns two writers to one merge destination. */
export function writersConflict(tx, left, right) {
  const a = left.scope.write;
  const b = right.scope.write;
  if (!a.length || !b.length) return false;
  const workspace = (task, row) =>
    assertWorkspaceBinding(tx, row.workspaceId ?? task.workspaceId ?? 'main').checkoutIdentity;
  return a.some(x => b.some(y => targetConflict(left, right,
    workspace(left, x) === workspace(right, y), x.path ?? x, y.path ?? y)));
}

// Preserve the dispatch guard when a stopped writer hands ownership to a different assignment.
export function managedHold(tx, row) {
  return row.coordinated || tx.board.dispatchAttempts?.some(attempt =>
    attempt.selection && attempt.assignmentId === row.assignmentId);
}

// Reservations can outlive an amendment or cancellation. Derive their targets only from
// the original physical key and frozen bindings, even if the current task points elsewhere.
function heldWriterConflict(tx, task, row) {
  const owner = tx.assignments.get(row.assignmentId);
  const roots = owner?.workspaceBindings?.filter(binding =>
    row.key.startsWith(canonicalPhysicalPathKey(binding.root).replace(/\/$/, '') + '/'));
  if (!roots?.length) {
    throw new BoardError('RECOVERY_REQUIRED', 'Reconcile the retained writer workspace.');
  }
  return roots.some(binding => {
    const base = canonicalPhysicalPathKey(binding.root).replace(/\/$/, '');
    const target = row.key.slice(base.length + 1);
    return task.scope.write.some(item => {
      const workspace = assertWorkspaceBinding(tx, item.workspaceId ?? task.workspaceId ?? 'main');
      return targetConflict(task, owner, workspace.checkoutIdentity === binding.checkoutIdentity,
        item.path ?? item, target);
    });
  });
}

// Two legacy manual claims keep physical path semantics. Scheduling must also respect every
// live write destination, and manual claims must never undercut a coordinated handoff.
function coordinatedConflict(tx, task, requested, held, scheduling) {
  let managed = scheduling;
  for (const attempt of tx.board.dispatchAttempts ?? []) {
    if (!inFlight(attempt)) continue;
    if (!attempt.selection) {
      // Legacy launch intents have no pinned consent. Never infer it from later task edits.
      if (task.sharedCheckoutWrites && task.id !== attempt.taskId) {
        const other = tx.tasks.get(attempt.taskId);
        if (!other || writersConflict(tx, task, { ...other, sharedCheckoutWrites: false }) ||
            resourcesConflict(requested, tx.taskResources.list({ taskId: other.id }))) return true;
      }
      continue;
    }
    if (task.id === attempt.taskId) {
      managed = true;
      continue;
    }
    const other = tx.tasks.get(attempt.taskId);
    if (!other || writersConflict(tx, task, other) ||
      resourcesConflict(requested, tx.taskResources.list({ taskId: other.id }))) return true;
  }
  return task.scope.write.length > 0 && held.some(row =>
    row.taskId !== task.id && row.kind === 'path' && row.mode === 'exclusive' &&
    (managed || task.sharedCheckoutWrites || managedHold(tx, row)) && heldWriterConflict(tx, task, row));
}

/** Two checkouts can share a logical destination or physically nest under one another. */
export function checkpointConflict(tx, owner, task) {
  return owner.id !== task.id && owner.replan?.protectedPaths?.some(path =>
    task.scope.write.some(output => overlaps(output.path ?? output, path) ||
      overlaps(scopeResourceKey(tx, task, output), scopeResourceKey(tx, owner, path))));
}

/** Check current reservations under the same write lock as assignment creation. */
export function resourcesAvailable(tx, task, { scheduling = false } = {}) {
  if (task.scope.write.length && tx.tasks.list().some(owner => checkpointConflict(tx, owner, task))) {
    return false;
  }
  // Filesystem aliases can appear after approval. Reuse the exact scope validator before any
  // reservation acquisition or stopped-owner transfer; prospective nonexistent leaves remain valid.
  for (const value of [...task.scope.read, ...task.scope.write]) {
    if (JSON.stringify(normalizeWorkspaceScope(tx, task, value, normalizeScope)) !== JSON.stringify(value)) {
      throw new BoardError('UNSAFE_PATH', 'Stored scope no longer resolves to its approved canonical path.');
    }
  }
  const requested = tx.taskResources.list({ taskId: task.id });
  const held = tx.reservations.list({ active: true });
  const expectedPaths = [
    ...task.scope.read.map(value => ({ key: scopeResourceKey(tx, task, value), mode: 'shared' })),
    ...task.scope.write.map(value => ({ key: scopeResourceKey(tx, task, value), mode: 'exclusive' })),
  ];
  const pathRows = requested.filter(resource => resource.kind === 'path')
    .map(resource => ({ key: resource.key, mode: resource.mode }));
  const ordered = values => values.map(value => JSON.stringify(value)).sort();
  // Legacy relative rows cannot bypass canonical reservations. Retained active holds are never
  // rebuilt from a potentially amended task scope; recovery must account for them explicitly.
  if (JSON.stringify(ordered(pathRows)) !== JSON.stringify(ordered(expectedPaths)) ||
    !held.every(resource => resource.kind !== 'path' || typeof resource.key === 'string' &&
      path.isAbsolute(resource.key) && resource.key === canonicalPhysicalPathKey(resource.key))) {
    throw new BoardError('RECOVERY_REQUIRED', 'Resource keys require explicit canonical reconciliation.');
  }
  return !resourcesConflict(requested, held) && !coordinatedConflict(tx, task, requested, held, scheduling);
}
