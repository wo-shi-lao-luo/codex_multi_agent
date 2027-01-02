/** Two atomic transitions for an already observed, returning independent checker.
 * Never start a host, change roles, accept the result or reuse a prior submission.
 */
import { BoardError } from '../domain/errors.mjs';

function checkTarget(tx, input) {
  const task = tx.tasks.get(input.taskId);
  const worker = tx.workers.get(input.workerId);
  const subject = tx.tasks.get(task?.verification?.subjectTaskId);
  if (!subject || !task.verification || task.scope.write.length || worker?.mode !== 'lead-proxy' ||
      !worker.executorKey || worker.hostId !== input.hostId || worker.role !== input.role ||
      !Number.isSafeInteger(input.subjectFreezeRevision) ||
      subject.freezeRevision !== input.subjectFreezeRevision || !input.subjectFreezeRevision) {
    throw new BoardError('CONFLICT', 'Confirm the exact read-only checker and current subject freeze.');
  }
  return { task, worker, subject };
}

export function recheckStart(tx, input, context, mutate) {
  const { task, worker, subject } = checkTarget(tx, input);
  const old = tx.tasks.get(input.previousTaskId);
  if (!old || old.id === task.id || old.cleanupPending || old.scope.write.length ||
      old.verification?.kind !== task.verification.kind ||
      old.verification.subjectTaskId !== subject.id ||
      !tx.submissions.list({ taskId: old.id }).some(row =>
        row.executorKey === worker.executorKey && row.actualExecutor.workerId === worker.id &&
        row.writesStopped && row.processStopped && row.inputBindings?.some(edge =>
          edge.taskId === subject.id && edge.gate === 'frozen-submission')) ||
      input.worker !== undefined || input.capacityObservation?.available !== true) {
    throw new BoardError('CONFLICT', 'Require a released prior check by this available worker.');
  }

  // Recompute against current reservations. No caller-selected slot, task filter or registration.
  const slots = [{ role: worker.role, workerId: worker.id }];
  mutate(tx, 'dispatch-next', { ...input, slots, slot: 0, taskIds: [task.id] },
    { ...context, returningCheckerTask: task.id });
  return mutate(tx, 'dispatch-bind', { ...input, status: 'known' }, context);
}

export function recheckFinish(tx, input, context, mutate) {
  const { worker } = checkTarget(tx, input);
  if (input.writesStopped !== true || input.processStopped !== true ||
      !Array.isArray(input.evidenceRefs) || !input.evidenceRefs.length ||
      !input.evidenceRefs.every(ref => typeof ref === 'string' && ref.trim()) ||
      typeof input.inputRevision !== 'string' || !input.inputRevision.trim()) {
    throw new BoardError('INVALID_INPUT', 'Require fresh evidence, revision and both stop confirmations.');
  }
  const submitted = mutate(tx, 'lead-proxy-report', { ...input,
    action: 'submit', reportedByWorkerId: worker.id }, context);
  return mutate(tx, 'release', { ...input, taskRevision: submitted.task.taskRevision }, context);
}
