/** Compose observed host handoffs inside the Board's existing mutation and receipt boundaries. */
import { dispatchCapacity, inFlight, occupiedAssignments } from '../domain/dispatch-state.mjs';
import { BoardError } from '../domain/errors.mjs';
import { currentExecutionEligibility } from '../domain/execution.mjs';
import { compositeId } from '../domain/identity.mjs';
import { executionRoots, verifyDispatchInputs } from './dispatch-inputs.mjs';
import { dispatchUnknown, roleUnresolved, usableSeat } from './dispatch.mjs';
import { resourcesAvailable } from './resources.mjs';
import { schedule } from './schedule.mjs';
import { isPhaseCheckpoint, summarizePhases } from './dispatch-metrics.mjs';

const validId = value => typeof value === 'string' && value.trim() && value.length <= 160;

function requireBind(condition, code, message) {
  if (!condition) throw new BoardError(code, message);
}

function dispatchAttempt(tx, attemptId) {
  return tx.board.dispatchAttempts?.find(attempt => attempt.attemptId === attemptId);
}

/** Verify physical pins on direct handoff and its replay, before any worker can start writing. */
function verifyDirectHandoff(tx, task, attempt, worker, { requireGrant = false } = {}) {
  const grant = tx.grants.get(compositeId(task.id, worker.id));
  currentExecutionEligibility(tx, task, { worker, grant, requireGrant: requireGrant || !!grant });
  requireBind(!task.cleanupPending && resourcesAvailable(tx, task), 'SCOPE_CONFLICT',
    'A direct handoff requires current resources and resolved ownership.');
  requireBind(!dispatchUnknown(tx, worker, task), 'RECOVERY_REQUIRED',
    'Reconcile the observed worker before handing off the direct claim.');
  const requiredWorkspaces = new Set([
    ...(attempt.selection.requiredWorkspaces ?? []),
    ...executionRoots(task),
  ]);
  verifyDispatchInputs(tx, { requiredWorkspaces: [...requiredWorkspaces] },
    attempt.selection.workspaceChecks);
}

/** Register an optional actual worker and bind one existing, exact managed invitation.
 * The caller owns the authenticated Lead transaction. Direct workers get a grant for a
 * later authenticated claim. Recorded and proxy workers get the normal atomic assignment.
 */
export function dispatchBind(tx, input, context, mutate) {
  const { attemptId, taskId, workerId, role, hostId, status, taskRevision, approvalRevision } = input;
  requireBind([attemptId, taskId, workerId, role, hostId].every(validId) && status === 'known' &&
    Number.isSafeInteger(taskRevision) && Number.isSafeInteger(approvalRevision), 'INVALID_INPUT',
    'Dispatch bind requires a known outcome, observed identity, and exact task and approval revisions.');

  const attempt = dispatchAttempt(tx, attemptId);
  requireBind(attempt?.taskId === taskId && attempt.selection && attempt.role === role &&
    ['planned', 'unknown'].includes(attempt.status), 'CONFLICT',
    'Bind an unresolved managed invitation for the same task and role.');
  const task = tx.tasks.get(taskId);
  requireBind(task?.state === 'open' && task.taskRevision === taskRevision &&
    task.approvalRevision === approvalRevision && attempt.selection.taskRevision === taskRevision &&
    attempt.selection.approvalRevision === approvalRevision, 'CONFLICT',
    'Refresh the task and invitation before binding.');

  if (input.worker !== undefined) {
    requireBind(input.worker?.id === workerId && input.worker.hostId === hostId &&
      input.worker.role === role && input.worker.mode !== 'lead-inline', 'INVALID_INPUT',
    'Registration must match the observed dispatch identity.');
    mutate(tx, 'register', input, context);
  }
  const worker = tx.workers.get(workerId);
  requireBind(worker?.executorKey && usableSeat(worker), 'UNAUTHORIZED',
    'The observed worker needs a registered, usable claim transport.');

  // Reuse the existing recorder and claim gates, including role/worker matching,
  // independence, revocation, current sources, and durable assignment provenance.
  const { attempt: known } = mutate(tx, 'record-dispatch', input, context);
  if (worker.mode === 'direct') {
    requireBind(input.claimToken === undefined, 'INVALID_INPUT',
      'A direct worker supplies its claim token at its own claim.');
    verifyDirectHandoff(tx, task, known, worker);
    mutate(tx, 'grant', input, context);
    return { attempt: known, task, handoff: 'direct-claim', assignment: null };
  }

  const assigned = mutate(tx, 'sync-task', { ...input, action: 'assign' }, context);
  return { ...assigned, attempt: dispatchAttempt(tx, attemptId), handoff: 'assigned' };
}

/** Replay only while the original assignment or pending direct handoff is still authorized. */
export function replayDispatchBind(tx, input, result, context, authorizeReplay) {
  const current = dispatchAttempt(tx, input.attemptId);
  const worker = tx.workers.get(input.workerId);
  requireBind(current?.status === 'known' && current.workerId === input.workerId &&
    current.taskId === input.taskId && current.role === input.role && current.hostId === input.hostId &&
    current.executorKey === result.attempt.executorKey && worker?.executorKey === current.executorKey,
    'STALE_ASSIGNMENT', 'The original observed executor no longer owns this handoff.');
  if (result.handoff === 'assigned') {
    requireBind(current.assignmentId === result.assignment?.id, 'STALE_ASSIGNMENT',
      'The original dispatch assignment changed.');
    return authorizeReplay(tx, 'assign', input, result, context);
  }

  const task = tx.tasks.get(input.taskId);
  requireBind(worker.mode === 'direct' && !current.assignmentId && task?.state === 'open' &&
    task.taskRevision === input.taskRevision && task.approvalRevision === input.approvalRevision,
    'STALE_ASSIGNMENT', 'The direct claim handoff has been consumed or superseded.');
  authorizeReplay(tx, 'grant', input, result, context);
  verifyDirectHandoff(tx, task, current, worker, { requireGrant: true });
}

/** Candidate registrations are filtered by durable Board facts. Live host capacity is unknown. */
export function idleCandidates(tx, attempts) {
  const occupied = new Set(occupiedAssignments(tx).map(row => row.executorKey));
  for (const attempt of attempts.filter(inFlight)) {
    if (attempt.executorKey) occupied.add(attempt.executorKey);
  }
  const candidates = new Map();
  for (const worker of tx.workers.list()) {
    const { id, role, mode, executorKey } = worker;
    if (executorKey && usableSeat(worker) && worker.hostId === worker.principal?.hostId &&
      !occupied.has(executorKey) && !candidates.has(executorKey) &&
      !roleUnresolved(attempts, role)) {
      candidates.set(executorKey, { workerId: id, role, mode });
    }
  }
  return [...candidates.values()];
}

/** A duration requires two commits. Atomic recheck binding has no separate start/end timing. */
function boardElapsed(start, end) {
  if (!start || !end || end.index <= start.index || end.time < start.time) {
    return { elapsedMs: null, state: 'unknown' };
  }
  if (start.operationId && start.operationId === end.operationId) {
    return { elapsedMs: null, state: 'same-commit' };
  }
  if (end.time === start.time && (!start.operationId || !end.operationId)) {
    return { elapsedMs: null, state: 'unknown' };
  }
  return { elapsedMs: end.time - start.time, state: 'observed' };
}

/** Pair durable Board events for the same task, attempt and assignment. These observations
 * include all delay between Board commits and cannot establish actual host execution timing.
 */
function observedTimings(events, attempts) {
  const plannedAt = new Map();
  const boundAt = new Map();
  const claims = new Map();
  const firstPhase = new Map();
  for (const [index, event] of events.entries()) {
    const { type, at, data, operationId } = event;
    const time = Date.parse(at);
    if (!Number.isFinite(time) || !data) continue;
    if (type === 'record-dispatch' && data.attempt) {
      const { attemptId, taskId, status } = data.attempt;
      if (status === 'planned') plannedAt.set(attemptId, { taskId, time, operationId, index });
      if (status === 'known') boundAt.set(attemptId, { taskId, time, operationId, index });
    }
    const { assignmentId, attemptId, taskId } = data;
    if (type === 'dispatch-claimed' && assignmentId && attemptId) {
      claims.set(attemptId, { assignmentId, taskId, time, operationId, index });
    }
    if (assignmentId && isPhaseCheckpoint(event) && !firstPhase.has(assignmentId)) {
      firstPhase.set(assignmentId, { taskId, time, operationId, index });
    }
  }
  return attempts.map(({ attemptId, taskId, assignmentId }) => {
    const sameTask = mark => mark?.taskId === taskId ? mark : undefined;
    const planned = sameTask(plannedAt.get(attemptId));
    const bound = sameTask(boundAt.get(attemptId));
    const claim = sameTask(claims.get(attemptId));
    const claimed = claim?.assignmentId === assignmentId ? claim : undefined;
    return {
      attemptId,
      inviteToBind: boardElapsed(planned, bound),
      inviteToClaim: boardElapsed(planned, claimed),
      bindToClaim: boardElapsed(bound, claimed),
      claimToFirstPhaseReport: boardElapsed(claimed, sameTask(firstPhase.get(assignmentId))),
    };
  });
}

/** Return a lead-only status snapshot without exposing raw evidence, authority, or workspace pins. */
export function dispatchStatus(tx, input) {
  requireBind((input.taskId === undefined || validId(input.taskId)) &&
    (input.attemptId === undefined || validId(input.attemptId)), 'INVALID_INPUT',
    'Use nonempty task or attempt IDs.');
  const allAttempts = tx.board.dispatchAttempts ?? [];
  const matchesFilter = attempt =>
    (input.taskId === undefined || attempt.taskId === input.taskId) &&
    (input.attemptId === undefined || attempt.attemptId === input.attemptId);
  const matches = allAttempts.filter(matchesFilter);
  // The journal is append-only by identity, but a legacy result can gain or lose
  // its task association. Keep the exclusive cursor in the unfiltered journal.
  const before = input.before === undefined ? allAttempts.length : input.before;
  requireBind(Number.isSafeInteger(before) && before >= 0 && before <= allAttempts.length &&
    (input.before === undefined || input.attemptId === undefined), 'INVALID_INPUT',
    'Use nextBefore from the same dispatch-status filter, or an exact attempt ID.');
  const pageSource = before === allAttempts.length ? matches :
    allAttempts.slice(0, before).filter(matchesFilter);
  const attempts = pageSource.slice(-100);
  const taskId = input.taskId ?? (input.attemptId === undefined ? undefined : attempts[0]?.taskId);
  const task = taskId ? tx.tasks.get(taskId) : null;
  let plan = null;
  if (task && !task.archived) plan = schedule(tx, { taskIds: [taskId] });
  else if (!taskId && input.attemptId === undefined) plan = schedule(tx, {});
  const counts = { planned: 0, known: 0, unknown: 0, failed: 0, claimed: 0, activeAssignments: 0 };
  const assignments = tx.assignments.list();
  const active = new Set(assignments.filter(row => row.active).map(row => row.id));
  for (const row of matches) {
    counts[row.status]++;
    if (row.assignmentId) counts.claimed++;
    if (active.has(row.assignmentId)) counts.activeAssignments++;
  }
  const projections = attempts.map(attempt => {
    const { attemptId, taskId, role, workerId, status, assignmentId } = attempt;
    const assigned = assignmentId ? tx.assignments.get(assignmentId) : null;
    // Unavailable assignment data is distinct from a released worker.
    return { attemptId, taskId, role, workerId, status, pending: inFlight(attempt),
      assignmentId: assignmentId ?? null, assignmentActive: assigned?.active ?? null };
  });
  const audit = tx.dispatchEvents?.();
  const events = Array.isArray(audit) ? audit : audit?.events ?? [];
  const boardTimings = observedTimings(events, attempts);
  const timings = boardTimings.map(({ attemptId, inviteToClaim }) => ({
    attemptId,
    inviteToClaimMs: inviteToClaim.elapsedMs,
  }));
  const assignmentId = input.attemptId === undefined ? undefined : attempts[0]?.assignmentId ?? null;
  const observation = summarizePhases(events, taskId, assignmentId, {
    assignments,
    eventLimit: audit?.eventLimit,
    truncated: audit?.truncated ?? null,
  });
  return {
    revision: tx.board.boardRevision,
    capacity: dispatchCapacity(allAttempts),
    attempts: projections,
    nextBefore: pageSource.length > attempts.length ? allAttempts.indexOf(attempts[0]) : null,
    pendingIds: matches.filter(inFlight).map(row => row.attemptId),
    readiness: plan && { candidateCount: plan.candidateCount, blockedCount: plan.blockedCount,
      waiting: plan.deferred, blocked: plan.blocked, truncated: plan.truncated },
    idleCandidates: idleCandidates(tx, allAttempts),
    anomalies: projections.filter(attempt => attempt.status === 'unknown' ||
      attempt.assignmentId && attempt.assignmentActive === null).map(attempt => ({
      attemptId: attempt.attemptId,
      code: attempt.status === 'unknown' ? 'HOST_OUTCOME_UNKNOWN' : 'ASSIGNMENT_UNAVAILABLE',
    })),
    metrics: {
      counts,
      observation,
      timings,
      boardTimings,
      timingSampleCount: timings.filter(row => row.inviteToClaimMs !== null).length,
      timingSource: audit ? 'board-audit' : null,
      hostTimingSource: null,
    },
  };
}
