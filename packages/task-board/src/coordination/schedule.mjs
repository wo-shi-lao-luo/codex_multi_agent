/** Derive the next bounded dispatch from live Board facts and host seats observed by the Lead.
 * This module never launches a worker, claims a task, changes a grant, or estimates host capacity.
 */
import { estimatedMinutes } from '../domain/delivery.mjs';
import { BoardError } from '../domain/errors.mjs';
import { currentExecutionEligibility } from '../domain/execution.mjs';
import { readOnlyRole, requireWorkerScope } from '../domain/executor.mjs';
import { compositeId } from '../domain/identity.mjs';
import { executionRoots, MAX_DISPATCH_CHECKS, verifyDispatchInputs } from './dispatch-inputs.mjs';
import { chooseBatch } from './dispatch-plan.mjs';
import { dispatchCapacity, inFlight, occupiedAssignments } from '../domain/dispatch-state.mjs';
import { recordDispatch, roleUnresolved, subjectIdentity, usableSeat } from './dispatch.mjs';
import { checkerRole } from './execution-evidence.mjs';
import { assignmentBarrier } from './projection.mjs';
import { resourcesAvailable, resourcesConflict, writersConflict } from './resources.mjs';

const invalid = message => { throw new BoardError('INVALID_INPUT', message); };
const validId = id => typeof id === 'string' && id.trim() && id.length <= 160;

/** One slot is a genuinely free role instance, not a configured concurrency limit. */
function seats(tx, slots = []) {
  if (!Array.isArray(slots) || slots.length > 6) invalid('Supply up to six observed free slots.');
  const identities = new Set();
  return slots.map(slot => {
    if (!validId(slot?.role) || slot.role === 'lead' ||
      Object.keys(slot).some(key => !['role', 'workerId'].includes(key))) invalid('Invalid slot.');
    if (!Object.hasOwn(slot, 'workerId')) return { role: slot.role };
    if (!validId(slot.workerId)) invalid('Invalid worker.');
    const worker = tx.workers.get(slot.workerId);
    if (!worker?.executorKey || worker.mode === 'lead-inline' || worker.role !== slot.role ||
      identities.has(worker.executorKey)) invalid('Each reused seat needs a distinct observed worker and role.');
    identities.add(worker.executorKey);
    return { role: slot.role, worker };
  });
}

function eligibleRoles(task) {
  return [...new Set(task.eligibleRoles.filter(role => validId(role) && role !== 'lead' &&
    (!task.scope.write.length || !readOnlyRole(role)) &&
    (!task.verification || checkerRole(task.verification.kind, role))))];
}

/** Reuse and spawning have different ambiguity rules. Do not infer a new slot from an idle card. */
function actionFor(tx, item, seat, busy) {
  const { task, author } = item;
  const { role, worker } = seat;
  if (!item.roles.includes(role)) return null;
  const attempts = tx.board.dispatchAttempts ?? [];
  if (roleUnresolved(attempts, role) ||
    attempts.some(a => inFlight(a) && a.taskId === task.id)) return 'unresolved';
  if (!worker) return 'spawn';
  if (role === 'lead') {
    if (busy.has(worker.executorKey)) return null;
    // Only an explicitly reapproved revision may replace a stale grant.
    const grant = tx.grants.get(compositeId(task.id, worker.id));
    if (grant?.revoked && grant.approvalRevision === task.approvalRevision) return null;
    try { requireWorkerScope(task, worker); } catch (error) {
      if (error instanceof BoardError) return null;
      throw error;
    }
    return 'lead';
  }
  if (worker.executorKey === author || busy.has(worker.executorKey) ||
    !usableSeat(worker) || worker.hostId !== worker.principal?.hostId) return null;
  const grant = tx.grants.get(compositeId(task.id, worker.id));
  try {
    requireWorkerScope(task, worker);
    if (!grant) return 'grant';
    currentExecutionEligibility(tx, task, { worker, grant, requireGrant: true });
    return 'assign';
  } catch (error) {
    if (!(error instanceof BoardError)) throw error;
    return null; // Do not silently regrant a revoked, stale or incompatible worker.
  }
}

function conflicts(tx, a, b) {
  return writersConflict(tx, a.task, b.task) || resourcesConflict(a.resources, b.resources);
}

/** Report only short codes. Workspace roots, credentials and evidence stay on their original paths. */
function candidate(tx, task, unlocks, invited, policy) {
  const hold = assignmentBarrier(tx, task);
  if (hold) return { id: task.id, reason: hold.readinessReason };
  try {
    currentExecutionEligibility(tx, task);
    if (executionRoots(task).length > MAX_DISPATCH_CHECKS) {
      return { id: task.id, reason: 'WORKSPACE_CHECK_LIMIT' };
    }
    if (!resourcesAvailable(tx, task, { scheduling: true })) {
      return { id: task.id, reason: 'SCOPE_CONFLICT' };
    }
    const author = subjectIdentity(tx, task);
    if (task.verification && !author) return { id: task.id, reason: 'SUBJECT_IDENTITY_UNKNOWN' };
    const roles = eligibleRoles(task);
    if (policy && task.allowLeadInline && !task.verification && task.orchestration.kind !== 'verification' &&
      (task.orchestration.kind === 'integration' || task.orchestration.interruptible) &&
      !executionRoots(task).length) roles.push('lead');
    if (!roles.length) return { id: task.id, reason: 'NO_ELIGIBLE_ROLE' };
    const item = { id: task.id, task, author, roles, resources: tx.taskResources.list({ taskId: task.id }),
      priority: Number.isSafeInteger(task.priority) && task.priority > 0 ? task.priority : 0,
      estimatedMinutes: estimatedMinutes(task.estimateMinutes),
      unlocks: unlocks?.get(task.id) ?? 0 };
    if (invited.some(other => other.task.id !== item.id && conflicts(tx, item, other))) {
      return { id: item.id, reason: 'DISPATCH_CONFLICT' };
    }
    return item;
  } catch (error) {
    if (!error.code) throw error;
    return { id: task.id, reason: error.code };
  }
}

// Legacy host intents have no selection or reservation. Both projections must still honor them.
function legacyInvitations(tx, pending) {
  return pending.flatMap(attempt => {
    const task = !attempt.selection && attempt.taskId && tx.tasks.get(attempt.taskId);
    return task ? [{ task, resources: tx.taskResources.list({ taskId: task.id }) }] : [];
  });
}

/** Expose only the durable queue stage. A preview, open grant or host seat is not a start. */
export function dispatchView(tx, task) {
  if (!['open', 'closed', 'canceled'].includes(task.state)) return {};
  const pending = (tx.board.dispatchAttempts ?? []).filter(inFlight);
  const invitation = pending.find(row => row.taskId === task.id);
  // Revocation does not undo an external launch. Its destination can remain held
  // before the worker has claimed, when there are no reservation rows to inspect.
  if (task.state !== 'open') {
    return invitation ? { dispatchState: 'releasing', dispatchReason: 'PENDING_DISPATCH' } : {};
  }
  if (!task.dispatchRequired && !invitation) return {};
  const item = candidate(tx, task, null, legacyInvitations(tx, pending));
  if (item.reason && item.reason !== 'NO_ELIGIBLE_ROLE') {
    return { dispatchState: 'blocked', dispatchReason: item.reason };
  }
  if ((invitation && !invitation.selection) || invitation?.status === 'unknown' ||
      (!invitation && item.roles?.every(role => roleUnresolved(pending, role)))) {
    return { dispatchState: 'blocked', dispatchReason: 'UNKNOWN_DISPATCH' };
  }
  if (invitation) return { dispatchState: 'dispatched' };
  if (!task.allowLeadInline && !dispatchCapacity(tx.board.dispatchAttempts).remaining) {
    return { dispatchState: 'blocked', dispatchReason: 'DISPATCH_CAPACITY' };
  }
  if (item.reason) return task.allowLeadInline ? {} : { dispatchState: 'blocked' };
  return { dispatchState: 'queued' };
}

function requestedTasks(tx, ids) {
  if (ids === undefined) return tx.tasks.list().filter(t => !t.archived && ['planned', 'open'].includes(t.state));
  if (!Array.isArray(ids) || !ids.length || ids.length > 100 ||
    !ids.every(validId) || new Set(ids).size !== ids.length) invalid('Supply 1–100 distinct task IDs.');
  return ids.map(id => {
    const task = tx.tasks.get(id);
    if (!task || task.archived) throw new BoardError('NOT_FOUND', 'Task unavailable.');
    return task;
  });
}

/** Rank before truncation. Limiting diagnostic rows must never silently drop a higher priority job. */
export function schedule(tx, input, policy, returningCheckerTask) {
  const revision = tx.board.boardRevision;
  if (input.expectedRevision !== undefined && input.expectedRevision !== revision) {
    throw new BoardError('CONFLICT', 'Refresh the scheduling snapshot.', { resync: true });
  }
  const limit = input.limit ?? 20;
  if (!Number.isSafeInteger(limit) || limit < 1 || limit > 100) invalid('Limit must be 1–100.');
  const slots = seats(tx, input.slots);
  // The Lead is additional local capacity, never a spawnable seat.
  if (policy?.lead) slots.push({ role: 'lead', worker: policy.lead });
  const busy = new Set(occupiedAssignments(tx).map(row => row.executorKey));
  const pending = (tx.board.dispatchAttempts ?? []).filter(inFlight);
  // Pre-claim invitations have no reservation rows. Include their work in every subsequent
  // selection, even if the caller requests a different subset of the queue.
  const invited = legacyInvitations(tx, pending);
  for (const attempt of pending) {
    if (attempt.executorKey) busy.add(attempt.executorKey);
  }
  const tasks = policy ? policy.taskIds.map(id => tx.tasks.get(id)) : requestedTasks(tx, input.taskIds);
  const unlocks = new Map();
  for (const edge of tx.dependencies.list()) {
    const target = tx.tasks.get(edge.taskId);
    if (target?.state === 'open' && !target.archived) {
      const id = edge.dependsOnTaskId;
      unlocks.set(id, (unlocks.get(id) ?? 0) + 1);
    }
  }
  const candidates = new Map();
  const blocked = [];
  for (const task of tasks) {
    if (!policy && task.orchestration && task.id !== returningCheckerTask) {
      blocked.push({ id: task.id, reason: 'MANAGED_GOAL' });
      continue;
    }
    const item = candidate(tx, task, unlocks, invited, policy);
    if (item.reason) {
      blocked.push(item);
      continue;
    }
    item.actions = slots.map(seat => actionFor(tx, item, seat, busy));
    // A verified reusable executor is cheaper than a fresh thread; rematching is still possible.
    item.options = ['assign', 'grant', 'spawn', 'lead'].flatMap(action =>
      item.actions.flatMap((value, index) => value === action ? [index] : []));
    if (policy) {
      const { kind } = task.orchestration;
      item.development = kind === 'development';
      item.tier = kind === 'integration' || kind === 'repair' ? 0 : kind === 'verification' ? 1 : 2;
    }
    candidates.set(item.id, item);
  }
  const capacity = dispatchCapacity(tx.board.dispatchAttempts);
  const plan = chooseBatch([...candidates.values()], slots, (a, b) => conflicts(tx, a, b),
    policy?.remaining, policy?.unblock, capacity.remaining);
  // A blocked sibling, WIP limit or path conflict can leave just one useful job.
  // Keep it local when authorized. Integration also gets first use of a free Lead.
  const local = slots.findIndex(seat => seat.role === 'lead');
  if (local >= 0 && !plan.selected.some(choice => choice.slot === local)) {
    const fill = plan.selected.find(({ id }) => {
      const item = candidates.get(id);
      return item.actions[local] === 'lead' &&
        (plan.selected.length === 1 || item.task.orchestration.kind === 'integration');
    });
    if (fill) fill.slot = local;
  }
  const selected = plan.selected.map(({ id, slot }) => {
    const { task, actions } = candidates.get(id);
    const { role, worker } = slots[slot];
    return { id, slot, role, action: role === 'lead' ? 'lead' : actions[slot], ...(worker && { workerId: worker.id }),
      ...(policy?.unblock.has(id) && candidates.get(id).development && { reason: 'verification-prerequisite' }),
      taskRevision: task.taskRevision, approvalRevision: task.approvalRevision,
      inputRevision: task.inputRevision, workspaceId: task.workspaceId,
      ...(task.estimateMinutes && { estimatedMinutes: candidates.get(id).estimatedMinutes }),
      ...(task.sharedCheckoutWrites && { sharedCheckoutWrites: true }),
      requiredWorkspaces: executionRoots(task) };
  });
  const deferred = plan.deferred.slice(0, limit).map(({ id, reason }) => {
    const item = candidates.get(id);
    if (reason === 'wip-limit') return { id, reason, roles: item.roles };
    if (input.slots === undefined) reason = 'capacity-unknown';
    else if (!slots.length) reason = 'capacity';
    else if (!item.options.length && item.actions.includes('unresolved')) reason = 'dispatch-unresolved';
    return { id, reason, roles: item.roles.slice(0, 10) };
  });
  return { revision, capacity, pending: pending.map(({ attemptId, taskId, role, status }) =>
    ({ attemptId, taskId, role, status })), availableSlots: input.slots === undefined ? null : input.slots.length,
    candidateCount: candidates.size, blockedCount: blocked.length, selected, deferred,
    blocked: blocked.slice(0, limit), truncated: blocked.length > limit || plan.deferred.length > limit };
}

/** Issue one host invitation from the exact observed snapshot. Recompute after each outcome.
 * The native Lead must still start/resume the role and prove which identity accepted.
 */
export function dispatchNext(tx, input, returningCheckerTask) {
  if (!Number.isSafeInteger(input.expectedRevision) || !Array.isArray(input.slots)) {
    invalid('Dispatch requires a fresh revision and observed free slots.');
  }
  const { selected, capacity, deferred } = schedule(tx, input, undefined, returningCheckerTask);
  if (deferred.some(item => item.id === input.taskId && item.reason === 'dispatch-capacity')) {
    throw new BoardError('LIMIT_EXCEEDED', 'Reconcile pending IDs through dispatch-status.', { capacity });
  }
  const selection = selected.find(item => item.id === input.taskId && item.role === input.role &&
    item.slot === input.slot);
  if (!selection) throw new BoardError('CONFLICT', 'Refresh the next available dispatch.');
  return inviteSelection(tx, input, selection);
}

/** The caller has recomputed this exact selection in the same write transaction. */
export function inviteSelection(tx, input, selection) {
  verifyDispatchInputs(tx, selection, input.workspaceChecks);
  tx.board.managedDispatch = true;
  const { attempt } = recordDispatch(tx, {
    actorId: input.actorId, attemptId: input.attemptId, role: selection.role, taskId: selection.id,
    status: 'planned', capacityObservation: { available: true, evidenceRefs: input.evidenceRefs },
    evidenceRefs: input.evidenceRefs,
  }, { ...selection, workspaceChecks: input.workspaceChecks ?? [] });
  return { selection, attempt: { attemptId: attempt.attemptId, status: attempt.status } };
}
