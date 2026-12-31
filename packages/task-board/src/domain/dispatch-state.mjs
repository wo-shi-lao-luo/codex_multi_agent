/** Shared host-handoff predicates for execution, retention and maintenance. */
export function inFlight(attempt) {
  return attempt.status === 'unknown' || attempt.status === 'planned' ||
    (attempt.status === 'known' && !!attempt.selection && !attempt.assignmentId);
}

/** A retained reservation can outlive its worker. Only an exact stopped submission frees the seat. */
export function occupiesSeat(tx, assignment) {
  if (!assignment.active) return false;
  const task = tx.tasks.get(assignment.taskId);
  if (!['submitted', 'closed'].includes(task?.state)) return true;
  return !tx.submissions.list({ taskId: assignment.taskId }).some(row =>
    row.assignmentId === assignment.id && row.freezeRevision === task.freezeRevision &&
    row.freezeValid && row.processStopped && row.writesStopped);
}

/** Identity comes from the observed principal, never a role or a user-selected alias. */
export function busyExecutor(tx, worker, taskId) {
  if (!worker.executorKey) return false; // Legacy workers cannot be treated as reusable seats.
  return tx.assignments.list({ active: true }).some(row => row.taskId !== taskId &&
    row.executorKey === worker.executorKey && occupiesSeat(tx, row));
}
