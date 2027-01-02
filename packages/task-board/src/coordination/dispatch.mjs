/** The Lead records host observations. An invitation is neither an executor nor a write grant. */
import { BoardError } from '../domain/errors.mjs';
import { checkerRole } from './execution-evidence.mjs';
import { executionRoots, verifyDispatchInputs } from './dispatch-inputs.mjs';
import { busyExecutor, dispatchCapacity, inFlight } from '../domain/dispatch-state.mjs';
import { currentExecutionEligibility } from '../domain/execution.mjs';
import { compositeId } from '../domain/identity.mjs';
import { foreignReadRoots } from '../domain/workspace-scope.mjs';

// The fact that an agent can read a task does not prove it can use its claim transport.
export function usableSeat(worker) {
  return worker.mode === 'lead-proxy' ? worker.capabilities.includes('read')
    : worker.mode !== 'lead-inline' && worker.capabilities.includes('write');
}

/** A verified host registration cannot be substituted by a second handle or a renamed role. */
export function dispatchUnknown(tx, worker, task) {
  return (tx.board.dispatchAttempts ?? []).some(a => {
    if (a.selection && inFlight(a)) {
      if (a.taskId === task.id) {
        return a.status !== 'known' || a.selection.taskRevision !== task.taskRevision ||
          a.workerId !== worker.id || a.role !== worker.role || a.executorKey !== worker.executorKey;
      }
      if (a.executorKey && a.executorKey === worker.executorKey) return true;
    }
    return a.status === 'unknown' && a.role === worker.role && (!a.taskId || a.taskId === task.id);
  });
}

/** A grant alone cannot attest which version the Lead selected in a different checkout. */
export function missingInvitation(tx, task, worker) {
  const delegated = task.dispatchRequired && worker?.mode !== 'lead-inline';
  return (delegated || foreignReadRoots(task).length > 0) && !(tx.board.dispatchAttempts ?? []).some(
    attempt => attempt.taskId === task.id && attempt.selection && inFlight(attempt)
  );
}

/** Recheck the input of retained assignments, excluding mutable outputs from cleanliness checks. */
export function verifyAssignedReads(tx, task, assignment) {
  const inputs = foreignReadRoots(task);
  if (!inputs.length) return;
  const invitation = tx.board.dispatchAttempts?.find(a => a.taskId === task.id &&
    a.assignmentId === assignment.id && a.selection);
  const checks = invitation?.selection.workspaceChecks ?? [];
  if (inputs.some(id => !checks.some(check => check.workspaceId === id))) {
    throw new BoardError('RECOVERY_REQUIRED', 'Release stopped work and dispatch with pinned read inputs.');
  }
  verifyDispatchInputs(tx, { requiredWorkspaces: inputs },
    checks.filter(check => inputs.includes(check.workspaceId)), task.scope.write);
}

/** Mark the handoff consumed in the assignment transaction, never on a successful tool call alone. */
export function consumeDispatch(tx, task, assignment, worker) {
  if (missingInvitation(tx, task, worker)) {
    throw new BoardError('RECOVERY_REQUIRED', 'Use dispatch-next and confirm the actual worker before claiming.');
  }
  const active = tx.board.dispatchAttempts?.find(a => a.taskId === task.id && a.selection && inFlight(a));
  if (active) {
    // A lost runtime asset or branch change after the invitation rolls back the whole claim.
    // Retained invitations from older versions omitted read roots. Never trust the old list alone.
    const roots = new Set([...(active.selection.requiredWorkspaces ?? []), ...executionRoots(task)]);
    verifyDispatchInputs(tx, { requiredWorkspaces: [...roots] }, active.selection.workspaceChecks);
    active.assignmentId = assignment.id;
    tx.audit('dispatch-claimed', { attemptId: active.attemptId, taskId: task.id, assignmentId: assignment.id });
  }
}

// A frozen task can only be verified by a different known identity. The actual acceptance
// check still runs against the final submission. A proposed new seat has no identity yet.
export function subjectIdentity(tx, task) {
  if (!task.verification) return null;
  const subject = tx.tasks.get(task.verification.subjectTaskId);
  return tx.submissions.list({ taskId: subject.id }).find(row =>
    row.freezeValid && row.freezeRevision === subject.freezeRevision)?.actualExecutor?.executorKey;
}

function checkedExecutor(tx, existing, input) {
  const task = tx.tasks.get(existing.taskId);
  const worker = tx.workers.get(input.workerId);
  const selection = existing.selection;
  if (!worker?.executorKey || worker.mode === 'lead-inline' || worker.role !== input.role ||
    worker.hostId !== input.hostId || worker.principal?.hostId !== input.hostId ||
    (selection.workerId && selection.workerId !== worker.id) ||
    (existing.executorKey && existing.executorKey !== worker.executorKey) ||
    task?.state !== 'open' || task.taskRevision !== selection.taskRevision ||
    !usableSeat(worker) || busyExecutor(tx, worker, task.id) ||
    tx.board.dispatchAttempts.some(a => a !== existing && inFlight(a) && a.executorKey === worker.executorKey)) {
    throw new BoardError('CONFLICT', 'Reconcile the observed worker and current task before assignment.');
  }
  const grant = tx.grants.get(compositeId(task.id, worker.id));
  currentExecutionEligibility(tx, task, { worker, grant, requireGrant: !!grant });
  if (task.verification) {
    const author = subjectIdentity(tx, task);
    if (!author || author === worker.executorKey || !checkerRole(task.verification.kind, worker.role)) {
      throw new BoardError('CONFLICT', 'The observed worker cannot independently verify this submission.');
    }
  }
  return worker.executorKey;
}

// The recorder rejects a new invitation to a role while its previous host outcome is unknown.
// Use the same condition for previews, including reuse of an apparently idle worker.
export function roleUnresolved(attempts, role) {
  return attempts.some(attempt => attempt.role === role && attempt.status === 'unknown');
}

/**
 * Record an observed dispatch in the Board transaction. Validation failures commit no attempt
 * or receipt. Correct only the observation; this operation never starts a host worker.
 */
export function recordDispatch(tx, input, selection) {
  const observation = input.capacityObservation;
  if (![true, false, null].includes(observation?.available)) {
    throw new BoardError(
      'INVALID_INPUT',
      'capacityObservation.available must be a JSON boolean or null.',
      {
        field: 'capacityObservation.available',
        expected: 'boolean|null',
        received: Array.isArray(observation?.available) ? 'array' : typeof observation?.available,
        retryable: true,
        nextStep: 'Use the actual host observation and retry the same command for this attemptId. '
          + 'Reuse the existing host dispatch. A known outcome requires true.',
      },
    );
  }
  if (typeof input.attemptId !== 'string' || !input.attemptId || typeof input.role !== 'string' ||
    !['planned', 'known', 'unknown', 'failed'].includes(input.status) ||
    !Array.isArray(observation.evidenceRefs) || !observation.evidenceRefs.length ||
    !Array.isArray(input.evidenceRefs) || !input.evidenceRefs.length) {
    throw new BoardError('INVALID_INPUT', 'An explicit bounded host observation is required.');
  }
  const attempts = tx.board.dispatchAttempts ?? [];
  const existing = attempts.find(attempt => attempt.attemptId === input.attemptId);
  const withdrawing = existing?.selection && existing.status === 'known' && !existing.assignmentId &&
    input.status === 'failed' && input.processStopped === true && input.writesStopped === true;
  if (existing && (selection || existing.role !== input.role ||
    (existing.selection && (existing.taskId !== input.taskId || input.status === 'planned')) ||
    existing.status === 'unknown' && !['known', 'failed'].includes(input.status) ||
    (!withdrawing && ['known', 'failed'].includes(existing.status)))) {
    throw new BoardError('CONFLICT', 'Resolve an unknown outcome without retrying or replacing its identity.');
  }
  // Resolving the original ID must remain possible even at full capacity.
  if (!existing && inFlight(input) && !dispatchCapacity(attempts).remaining) {
    throw new BoardError('LIMIT_EXCEEDED',
      'Outstanding invitation limit reached. Reconcile pending IDs through dispatch-status.',
      { capacity: dispatchCapacity(attempts) });
  }
  if (!existing && input.status === 'planned' && roleUnresolved(attempts, input.role)) {
    throw new BoardError('RECOVERY_REQUIRED', 'Resolve the related unknown host outcome before retrying.');
  }
  if (input.status === 'known') {
    if (observation.available !== true) {
      throw new BoardError(
        'INVALID_INPUT',
        'Known dispatch requires capacityObservation.available to be true.',
        {
          field: 'capacityObservation.available',
          expected: 'true',
          retryable: false,
          nextStep: 'Reconcile the actual host outcome for this attemptId. Use unknown if it is uncertain.',
        },
      );
    }
    if (!input.hostId || !input.workerId) {
      throw new BoardError(
        'INVALID_INPUT', 'Known dispatch requires observed real host and worker identities.',
      );
    }
  }
  const handoff = existing?.selection ?? selection;
  const executorKey = handoff && input.status === 'known' ? checkedExecutor(tx, existing, input)
    : existing?.executorKey ?? (selection?.workerId ? tx.workers.get(selection.workerId).executorKey : null);
  const attempt = { ...(handoff && { selection: handoff, executorKey }), attemptId: input.attemptId, role: input.role, status: input.status,
    taskId: input.taskId ?? null, hostId: input.hostId ?? null, workerId: input.workerId ?? null,
    capacityObservation: observation, evidenceRefs: input.evidenceRefs };
  tx.board.dispatchAttempts = existing ? attempts.map(item => item === existing ? attempt : item) :
    [...attempts, attempt];
  tx.audit('record-dispatch', { actorId: input.actorId, attempt });
  return { attempt };
}
