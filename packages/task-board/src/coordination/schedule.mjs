/** Derive the next bounded dispatch from live Board facts and host seats observed by the Lead.
 * This module never launches a worker, claims a task, changes a grant, or estimates host capacity.
 */
import { BoardError } from '../domain/errors.mjs';
import { currentExecutionEligibility } from '../domain/execution.mjs';
import { readOnlyRole, requireWorkerScope } from '../domain/executor.mjs';
import { compositeId } from '../domain/identity.mjs';
import { executionRoots, verifyDispatchInputs } from './dispatch-inputs.mjs';
import { chooseBatch } from './dispatch-plan.mjs';
import { inFlight, occupiesSeat } from '../domain/dispatch-state.mjs';
import { recordDispatch, subjectIdentity, usableSeat } from './dispatch.mjs';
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
  if (attempts.some(a => inFlight(a) && a.taskId === task.id ||
    a.status === 'unknown' && (a.taskId === task.id || a.role === role &&
      (!worker || !a.taskId)))) return 'unresolved';
  if (!worker) return 'spawn';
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
function candidate(tx, task, occupied, unlocks) {
  const hold = assignmentBarrier(tx, task);
  if (hold) return { id: task.id, reason: hold.readinessReason };
  try {
    currentExecutionEligibility(tx, task);
    if (!resourcesAvailable(tx, task) || occupied.some(other => writersConflict(tx, task, other))) {
      return { id: task.id, reason: 'SCOPE_CONFLICT' };
    }
    const author = subjectIdentity(tx, task);
    if (task.verification && !author) return { id: task.id, reason: 'SUBJECT_IDENTITY_UNKNOWN' };
    const roles = eligibleRoles(task);
    if (!roles.length) return { id: task.id, reason: 'NO_ELIGIBLE_ROLE' };
    return { id: task.id, task, author, roles, resources: tx.taskResources.list({ taskId: task.id }),
      priority: Number.isSafeInteger(task.priority) && task.priority > 0 ? task.priority : 0,
      unlocks: unlocks.get(task.id) ?? 0 };
  } catch (error) {
    if (!error.code) throw error;
    return { id: task.id, reason: error.code };
  }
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
export function schedule(tx, input) {
  const revision = tx.board.boardRevision;
  if (input.expectedRevision !== undefined && input.expectedRevision !== revision) {
    throw new BoardError('CONFLICT', 'Refresh the scheduling snapshot.', { resync: true });
  }
  const limit = input.limit ?? 20;
  if (!Number.isSafeInteger(limit) || limit < 1 || limit > 100) invalid('Limit must be 1–100.');
  const slots = seats(tx, input.slots);
  const active = tx.assignments.list({ active: true });
  const occupied = active.map(row => tx.tasks.get(row.taskId)).filter(Boolean);
  const busy = new Set(active.filter(row => occupiesSeat(tx, row)).map(row => row.executorKey));
  const pending = (tx.board.dispatchAttempts ?? []).filter(inFlight);
  // Pre-claim invitations have no reservation rows. Include their work in every subsequent
  // selection, even if the caller requests a different subset of the queue.
  const invited = [];
  for (const attempt of pending) {
    if (attempt.executorKey) busy.add(attempt.executorKey);
    const task = attempt.taskId && tx.tasks.get(attempt.taskId);
    if (task) invited.push({ task, resources: tx.taskResources.list({ taskId: task.id }) });
  }
  const tasks = requestedTasks(tx, input.taskIds);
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
    const item = candidate(tx, task, occupied, unlocks);
    if (item.reason) {
      blocked.push(item);
      continue;
    }
    if (invited.some(other => other.task.id !== item.id && conflicts(tx, item, other))) {
      blocked.push({ id: item.id, reason: 'DISPATCH_CONFLICT' });
      continue;
    }
    item.actions = slots.map(seat => actionFor(tx, item, seat, busy));
    // A verified reusable executor is cheaper than a fresh thread; rematching is still possible.
    item.options = ['assign', 'grant', 'spawn'].flatMap(action =>
      item.actions.flatMap((value, index) => value === action ? [index] : []));
    candidates.set(item.id, item);
  }
  const plan = chooseBatch([...candidates.values()], slots, (a, b) => conflicts(tx, a, b));
  const selected = plan.selected.map(({ id, slot }) => {
    const { task, actions } = candidates.get(id);
    const { role, worker } = slots[slot];
    return { id, slot, role, action: actions[slot], ...(worker && { workerId: worker.id }),
      taskRevision: task.taskRevision, approvalRevision: task.approvalRevision,
      inputRevision: task.inputRevision, workspaceId: task.workspaceId,
      requiredWorkspaces: executionRoots(task) };
  });
  const deferred = plan.deferred.slice(0, limit).map(({ id, reason }) => {
    const item = candidates.get(id);
    if (input.slots === undefined) reason = 'capacity-unknown';
    else if (!slots.length) reason = 'capacity';
    else if (!item.options.length && item.actions.includes('unresolved')) reason = 'dispatch-unresolved';
    return { id, reason, roles: item.roles.slice(0, 10) };
  });
  return { revision, pending: pending.map(({ attemptId, taskId, role, status }) =>
    ({ attemptId, taskId, role, status })), availableSlots: input.slots === undefined ? null : slots.length,
    candidateCount: candidates.size, blockedCount: blocked.length, selected, deferred,
    blocked: blocked.slice(0, limit), truncated: blocked.length > limit || plan.deferred.length > limit };
}

/** Issue one host invitation from the exact observed snapshot. Recompute after each outcome.
 * The native Lead must still start/resume the role and prove which identity accepted.
 */
export function dispatchNext(tx, input) {
  if (!Number.isSafeInteger(input.expectedRevision) || !Array.isArray(input.slots)) {
    invalid('Dispatch requires a fresh revision and observed free slots.');
  }
  const { selected } = schedule(tx, input);
  const selection = selected.find(item => item.id === input.taskId && item.role === input.role &&
    item.slot === input.slot);
  if (!selection) throw new BoardError('CONFLICT', 'Refresh the next available dispatch.');
  verifyDispatchInputs(tx, selection, input.workspaceChecks);
  const { attempt } = recordDispatch(tx, {
    actorId: input.actorId, attemptId: input.attemptId, role: selection.role, taskId: selection.id,
    status: 'planned', capacityObservation: { available: true, evidenceRefs: input.evidenceRefs },
    evidenceRefs: input.evidenceRefs,
  }, { ...selection, workspaceChecks: input.workspaceChecks ?? [] });
  return { selection, attempt: { attemptId: attempt.attemptId, status: attempt.status } };
}
