/** Shared host-handoff predicates for execution, retention and maintenance. */
export function inFlight(attempt) {
  return attempt.status === 'unknown' || attempt.status === 'planned' ||
    (attempt.status === 'known' && !!attempt.selection && !attempt.assignmentId);
}

// Keep the v4 journal intact, including workspace pins and immutable attempt identities.
// An accepted handoff is governed by the assignment/resource limits from then on.
export function dispatchCapacity(attempts = []) {
  const limit = 100;
  const used = attempts.filter(inFlight).length;
  return { limit, used, remaining: Math.max(0, limit - used), retained: attempts.length };
}

/** Revoking a credential does not stop its holder. Include retained reservations until release. */
export function occupiedAssignments(tx) {
  const active = tx.assignments.list({ active: true });
  const held = new Map(active.map(row => [row.id, row]));
  for (const { assignmentId } of tx.reservations.list({ active: true })) {
    if (!held.has(assignmentId)) held.set(assignmentId, tx.assignments.get(assignmentId));
  }
  return [...held.values()].filter(row => !stoppedSubmission(tx, row));
}

// A stopped author can move to independent work while their submitted files stay reserved.
function stoppedSubmission(tx, assignment) {
  const task = tx.tasks.get(assignment.taskId);
  if (!['submitted', 'closed'].includes(task?.state)) return false;
  return tx.submissions.list({ taskId: assignment.taskId }).some(row =>
    row.assignmentId === assignment.id && row.freezeRevision === task.freezeRevision &&
    row.freezeValid && row.processStopped && row.writesStopped);
}

/** Identity comes from the observed principal, never a role or a user-selected alias. */
export function busyExecutor(tx, worker, taskId) {
  if (!worker.executorKey) return false; // Legacy workers cannot be treated as reusable seats.
  return occupiedAssignments(tx).some(row => row.taskId !== taskId && row.executorKey === worker.executorKey);
}
