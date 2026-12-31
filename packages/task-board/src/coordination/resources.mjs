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

/** A separate checkout isolates bytes, but never assigns two writers to one merge destination. */
export function writersConflict(tx, left, right) {
  const a = left.scope.write;
  const b = right.scope.write;
  if (!a.length || !b.length) return false;
  const workspace = (task, row) =>
    assertWorkspaceBinding(tx, row.workspaceId ?? task.workspaceId ?? 'main').checkoutIdentity;
  return a.some(x => b.some(y => workspace(left, x) === workspace(right, y) ||
    overlaps(x.path ?? x, y.path ?? y)));
}

// Legacy manual claims retain physical-path semantics when neither party used a managed
// dispatch. Never let a separate manual claim invalidate a scheduled invitation or live writer.
function coordinatedConflict(tx, task, requested) {
  const attempts = tx.board.dispatchAttempts ?? [];
  const guarded = new Set();
  let managed = false;
  for (const attempt of attempts) {
    if (!attempt.selection) continue;
    if (attempt.assignmentId) guarded.add(attempt.assignmentId);
    if (!inFlight(attempt)) continue;
    if (task.id === attempt.taskId) {
      managed = true;
      continue;
    }
    const other = tx.tasks.get(attempt.taskId);
    if (!other || writersConflict(tx, task, other) ||
      resourcesConflict(requested, tx.taskResources.list({ taskId: other.id }))) return true;
  }
  if (!managed && !guarded.size) return false;
  return tx.assignments.list({ active: true }).some(owner =>
    owner.taskId !== task.id && (managed || guarded.has(owner.id)) &&
    writersConflict(tx, task, tx.tasks.get(owner.taskId)));
}

/** Check current reservations under the same write lock as assignment creation. */
export function resourcesAvailable(tx, task) {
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
  return !resourcesConflict(requested, held) && !coordinatedConflict(tx, task, requested);
}
