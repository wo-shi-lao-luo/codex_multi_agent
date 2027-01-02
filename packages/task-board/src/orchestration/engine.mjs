/** Run finite scheduling cycles in the existing Board transaction. Host calls always
 * happen after commit. A new host observation is required before another batch. */
import { randomUUID } from 'node:crypto';
import { schedule, inviteSelection } from '../coordination/schedule.mjs';
import { reportOperation } from '../coordination/team-sync.mjs';
import { verifyDispatchInputs } from '../coordination/dispatch-inputs.mjs';
import { hostActions } from './host-adapter.mjs';
import { check, horizon, prepare } from './plan.mjs';

function requireGoal(tx, goalId, taskId) {
  check(typeof goalId === 'string' && typeof taskId === 'string' &&
    tx.tasks.get(taskId)?.orchestration?.goalId === goalId, 'Wrong goal or task.', 'CONFLICT');
}

/** Retain explicit blocked, pending, and submitted work instead of treating an empty queue as done. */
export function preview(tx, input) {
  const policy = horizon(tx, input);
  const { lead, remaining, taskIds, ids, unblock, ...progress } = policy;
  const plan = schedule(tx, { slots: input.slots, expectedRevision: input.expectedRevision }, policy);
  const pending = plan.pending.filter(attempt => ids.has(attempt.taskId));
  const activeTasks = [...ids].map(id => tx.tasks.get(id));
  const writerModes = activeTasks.filter(t => t.scope.write.length && !['closed', 'canceled'].includes(t.state))
    .map(t => ({ taskId: t.id, workspaceId: t.workspaceId,
      mode: t.workspaceId !== 'main' ? 'registered' : t.sharedCheckoutWrites ? 'shared' : 'exclusive-main' }));
  const holds = activeTasks.filter(t => t.state === 'blocked' && t.blockedReason)
    .map(t => ({ taskId: t.id, taskRevision: t.taskRevision, ...t.blockedReason }));
  return { goalId: input.goalId, revision: plan.revision, capacity: plan.capacity,
    holds, writerModes, ...progress, pending,
    selected: plan.selected, deferred: plan.deferred, blocked: plan.blocked, truncated: plan.truncated,
    leadAvailable: !!lead, availableSlots: plan.availableSlots };
}

function reserveBatch(tx, input, context, mutate) {
  check(input.expectedRevision === tx.board.boardRevision, 'Refresh the scheduling snapshot.', 'CONFLICT');
  check(Array.isArray(input.slots) && Array.isArray(input.evidenceRefs) &&
    input.evidenceRefs.length && input.evidenceRefs.every(ref => typeof ref === 'string' && ref.trim()),
  'Supply observed slots and capacity evidence.');
  const { selected, deferred } = preview(tx, input);
  if (!selected.length && deferred.some(item => item.reason === 'dispatch-capacity')) {
    check(false, 'Reconcile pending IDs through dispatch-status.', 'LIMIT_EXCEEDED');
  }
  check(selected.length, 'No compatible ready work. Inspect orchestrate-status.', 'NO_READY_TASK');
  const invitations = [];
  let local = null;
  for (const choice of selected) {
    if (choice.action === 'lead') {
      verifyDispatchInputs(tx, choice, input.workspaceChecks?.[choice.id] ?? []);
      const { task, assignment } = mutate(tx, 'sync-task', {
        actorId: input.actorId, leadToken: input.leadToken, generation: input.generation,
        action: 'assign', workerId: tx.board.leadId, taskId: choice.id,
        taskRevision: choice.taskRevision, approvalRevision: choice.approvalRevision,
        claimToken: input.leadClaimToken,
      }, { ...context, scheduledLead: choice.id });
      local = { taskId: task.id, taskRevision: task.taskRevision, assignmentId: assignment.id };
      continue;
    }
    invitations.push(inviteSelection(tx, {
      actorId: input.actorId, attemptId: randomUUID(), evidenceRefs: input.evidenceRefs,
      workspaceChecks: input.workspaceChecks?.[choice.id] ?? [],
    }, choice));
  }
  return { local, actions: hostActions(input.provider, invitations) };
}

/** Reporting and releasing are distinct from acceptance. Never manufacture evidence
 * from a host stop, or let one task's token acknowledge another assignment. */
function receive(tx, input, context, mutate) {
  const { report, goalId, release = false } = input;
  requireGoal(tx, goalId, report?.taskId);
  check(['report', 'submit', 'block'].includes(report.action), 'Supply an explicit report action.');
  const envelope = { actorId: input.actorId, leadToken: input.leadToken, generation: input.generation };
  const op = reportOperation(tx, report);
  let { task } = mutate(tx, op, { ...report, ...envelope, reportedByWorkerId: report.workerId }, context);
  if (release) {
    check(release === true && report.action === 'submit' && report.processStopped === true &&
      report.writesStopped === true, 'Only a stopped submission can release its resources.');
    ({ task } = mutate(tx, 'release', { ...envelope, taskId: task.id,
      taskRevision: task.taskRevision, processStopped: true, writesStopped: true }, context));
  }
  return { taskId: task.id, state: task.state, taskRevision: task.taskRevision,
    approvalRevision: task.approvalRevision, inputRevision: task.inputRevision,
    cleanupPending: task.cleanupPending,
    nextStep: task.state === 'submitted' ? (task.cleanupPending ? 'confirm-stop-and-release' : 'verify-freeze')
      : task.state === 'blocked' ? 'inspect-blocker' : 'continue', ...(task.blockedReason && { blockedReason: task.blockedReason }) };
}

export function orchestrate(tx, operation, input, context, mutate) {
  check(!tx.board.recoveryRequired, 'Reconcile restored work first.', 'RECOVERY_REQUIRED');
  if (operation === 'orchestrate-next') return reserveBatch(tx, input, context, mutate);
  if (operation === 'orchestrate-bind') {
    requireGoal(tx, input.goalId, input.taskId);
    return mutate(tx, 'dispatch-bind', input, context);
  }
  let receipt;
  if (operation === 'orchestrate-start') prepare(tx, input, context, mutate);
  else receipt = receive(tx, input, context, mutate);
  // The outer storage transaction increments boardRevision exactly once on success.
  const plan = preview(tx, { ...input, expectedRevision: undefined });
  return { ...plan, revision: tx.board.boardRevision + 1, receipt };
}
