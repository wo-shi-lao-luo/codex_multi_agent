/** A goal groups live task contracts. It never reserves a file or duplicates Board state. */
import { BoardError } from '../domain/errors.mjs';
import { inFlight, occupiedAssignments } from '../domain/dispatch-state.mjs';
import { supersededChecks } from './history.mjs';

const kinds = ['development', 'integration', 'verification', 'repair', 'design'];
const valid = value => typeof value === 'string' && !!value.trim() && value.length <= 160;
export function check(ok, message, code = 'INVALID_INPUT') {
  if (!ok) throw new BoardError(code, message);
}

export function goalTasks(tx, goalId) {
  check(valid(goalId), 'A bounded goalId is required.');
  return tx.tasks.list().filter(task => !task.archived && task.orchestration?.goalId === goalId);
}

/** Apply the same ownership rules to package creation and subsequent amendments. */
export function checkOwnership(task, { kind, interruptible }) {
  check(!task.verification || kind === 'verification', 'Use verification for a frozen subject check.');
  if (kind === 'verification' || task.verification) {
    check(!task.allowLeadInline, 'An independent check cannot be assigned to the Lead.');
  }
  if (task.allowLeadInline && kind !== 'integration') {
    check(interruptible, 'Lead fill-in work must be interruptible.');
  }
  check(task.allowLeadInline || Array.isArray(task.eligibleRoles) && task.eligibleRoles.some(role => role !== 'lead'),
    'Provide an eligible worker or explicit Lead authorization.');
}

/** Reuse approval, role, dependency, source, path and grant checks for each package.
 * All packages are staged in one transaction, in upstream-first order. */
export function prepare(tx, input, context, mutate) {
  const { goalId, packages, contractApproved } = input;
  const existing = goalTasks(tx, goalId);
  check(contractApproved === true && Array.isArray(packages) && packages.length &&
    packages.length <= 24, 'Approve one to 24 ordered packages.');
  const previous = existing[0]?.orchestration.wipLimit;
  const limit = input.wipLimit ?? previous ?? 6;
  check(Number.isSafeInteger(limit) && limit >= 1 && limit <= 7 &&
    (!previous || previous === limit), 'Use the existing goal limit or 1–7 at creation.');
  const single = !existing.length && packages.length === 1;
  if (single) check(valid(input.serialReason) && valid(input.recheckAt),
    'Use direct execution for small tasks. A single coordinated package needs serialReason and recheckAt.');
  for (const spec of packages) {
    const { task, kind, interruptible = false } = spec ?? {};
    check(kinds.includes(kind) && valid(task?.id) && typeof interruptible === 'boolean',
      'Each package needs a task, a supported kind and optional interruptible flag.');
    check(task.id !== goalId && !task.orchestration, 'The goal itself cannot own a package.');
    checkOwnership(task, spec);
    const approved = mutate(tx, 'sync-task', { actorId: input.actorId, leadToken: input.leadToken,
      generation: input.generation, action: 'prepare', contractApproved, task }, context).task;
    approved.orchestration = { goalId, kind, interruptible, wipLimit: limit,
      ...(single && { serialReason: input.serialReason, recheckAt: input.recheckAt }) };
    tx.tasks.put(approved);
  }
}

// A submitted package can be waiting on a check that itself needs another
// developer's output. Only that prerequisite chain may use a released seat.
function prerequisites(tx, tasks, waiting) {
  const subjects = new Set(waiting.map(t => t.id));
  const pending = tasks.filter(t => t.state === 'open' && subjects.has(t.verification?.subjectTaskId));
  const ids = new Set();
  while (pending.length) {
    for (const edge of tx.dependencies.list({ taskId: pending.pop().id })) {
      if (ids.has(edge.dependsOnTaskId)) continue;
      const parent = tx.tasks.get(edge.dependsOnTaskId);
      if (parent?.state !== 'open' || parent.archived) continue;
      ids.add(parent.id);
      pending.push(parent);
    }
  }
  return ids;
}

/** Reduce new starts when work is waiting for integration or validation. Repairs and
 * checks remain eligible, even at capacity. Never count a pending invitation twice.
 * `reconcile` reports outstanding work. `superseded` explains stale accepted checks
 * covered by current acceptance, without changing their stored status or evidence.
 */
export function horizon(tx, input) {
  const tasks = goalTasks(tx, input.goalId);
  check(tasks.length, 'Unknown or archived goal.', 'NOT_FOUND');
  const active = occupiedAssignments(tx);
  const pending = (tx.board.dispatchAttempts ?? []).filter(inFlight);
  const held = new Set([...active, ...pending].map(item => item.taskId));
  const open = tasks.filter(t => ['open', 'planned'].includes(t.state));
  const waiting = tasks.filter(t => t.state === 'submitted');
  const inProgress = tasks.filter(t => t.orchestration.kind === 'development' &&
    (held.has(t.id) || t.state === 'submitted' || t.state === 'blocked')).length;
  const lead = tx.workers.get(tx.board.leadId);
  const leadFree = input.leadAvailable === true && lead?.mode === 'lead-inline' &&
    !active.some(row => row.workerId === lead.id || lead.executorKey && row.executorKey === lead.executorKey);
  const pressure = tasks[0].orchestration.wipLimit;
  const remaining = Math.max(0, pressure - inProgress);
  const writing = tasks.filter(t => t.orchestration.kind === 'development' && held.has(t.id)).length;
  const unblock = !remaining && writing < pressure && waiting.length
    ? prerequisites(tx, tasks, waiting) : new Set();
  const stale = t => t.needsReconcile || t.cleanupPending ||
    (t.state === 'closed' && (!t.resultValid || !t.inputValid));
  const staleTasks = tasks.filter(stale);
  const superseded = supersededChecks(tx, tasks, staleTasks, held);
  const historicalIds = new Set(superseded.map(check => check.taskId));
  const reconcile = staleTasks.filter(task => !historicalIds.has(task.id)).map(task => task.id);
  return {
    lead: leadFree ? lead : null, remaining, unblock, ids: new Set(tasks.map(t => t.id)),
    taskIds: open.map(t => t.id), inProgress, wipLimit: pressure,
    // A claim identifies the accountable worker. It is not proof of host activity.
    assigned: active.filter(row => tasks.some(t => t.id === row.taskId)).map(row =>
      ({ taskId: row.taskId, workerId: row.workerId, active: row.active })),
    submitted: waiting.map(t => t.id),
    reconcile,
    superseded,
    blockedTasks: tasks.filter(t => t.state === 'blocked').map(t => t.id),
    closed: !reconcile.length &&
      tasks.every(t => ['closed', 'canceled'].includes(t.state) && !held.has(t.id)),
  };
}
