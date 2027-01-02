/** Resume rejected work through the normal claim path inside one authenticated Board write. */
import { createHash } from 'node:crypto';
import { dispatchCapacity, inFlight } from '../domain/dispatch-state.mjs';
import { BoardError } from '../domain/errors.mjs';
import { currentExecutionEligibility } from '../domain/execution.mjs';
import { invalidateOutputs } from '../domain/graph.mjs';
import { compositeId } from '../domain/identity.mjs';
import { foreignReadRoots } from '../domain/workspace-scope.mjs';
import { verifyAssignedReads } from './dispatch.mjs';
import { hasPendingHumanStep } from './human-step.mjs';
import { verifyDispatchInputs } from './dispatch-inputs.mjs';
import { inviteSelection } from './schedule.mjs';
import { preview as previewGoal } from '../orchestration/engine.mjs';

function requireRepair(condition, code, message) {
  if (!condition) throw new BoardError(code, message);
}

const nonempty = value => typeof value === 'string' && value.trim().length > 0;
const references = values => Array.isArray(values) && values.length > 0 && values.every(nonempty);

/** Resolve the exact stopped author from the current freeze, never from the request's identity. */
function stoppedOwner(tx, task) {
  if (task?.state !== 'submitted' || task.archived || task.cleanupPending) return null;
  const active = { taskId: task.id, active: true };
  if (tx.assignments.list(active).length || tx.reservations.list(active).length) return null;

  const submission = tx.submissions.list({ taskId: task.id }).find(row =>
    row.freezeValid && row.freezeRevision === task.freezeRevision &&
    row.writesStopped === true && row.processStopped === true);
  if (!submission) return null;
  const previous = tx.assignments.get(submission.assignmentId);
  if (!previous || previous.active !== false || previous.taskId !== task.id ||
      previous.generation !== tx.board.generation) return null;

  const worker = tx.workers.get(previous.workerId);
  if (!worker || [submission.actualExecutor, previous.actualExecutor].some(author =>
    author?.workerId !== worker.id || author.role !== worker.role ||
    author.executionMode !== worker.mode || author.executorKey !== worker.executorKey) ||
    previous.executorKey !== worker.executorKey || submission.executorKey !== worker.executorKey) {
    return null;
  }

  const managed = worker.mode !== 'lead-inline' &&
    (task.dispatchRequired === true || task.orchestration || foreignReadRoots(task).length > 0 ||
      (tx.board.dispatchAttempts ?? []).some(attempt =>
        attempt.selection && attempt.assignmentId === previous.id));
  return { submission, previous, worker, managed: Boolean(managed) };
}

/** Lead-only diagnostic for a released task; claim-time eligibility is checked on every write.
 * Resource counts deliberately omit physical paths and named resource identifiers.
 */
export function repairOptions(tx, task) {
  const owner = stoppedOwner(tx, task);
  if (!owner || tx.board.recoveryRequired || !task.inputValid || task.needsReconcile || task.questionHold ||
      hasPendingHumanStep(tx.board, task) ||
      !Number.isSafeInteger(task.approvalRevision) || task.approvalRevision < 1 ||
      !Number.isSafeInteger(task.inputRevision) || task.inputRevision < 1) return null;

  const { worker, managed } = owner;
  const capacity = dispatchCapacity(tx.board.dispatchAttempts);
  const grant = tx.grants.get(compositeId(task.id, worker.id));
  if (!grant || grant.revoked || grant.approvalRevision !== task.approvalRevision ||
      grant.executionMode !== worker.mode || (managed && (!worker.executorKey ||
        worker.mode === 'direct'))) return null;

  const resources = tx.taskResources.list({ taskId: task.id });
  return {
    operation: 'resume-repair', taskId: task.id, taskRevision: task.taskRevision,
    expectedInputRevision: task.inputRevision, expectedApprovalRevision: task.approvalRevision,
    workerId: worker.id, hostId: worker.hostId ?? null, role: worker.role,
    ...(task.orchestration && { goalId: task.orchestration.goalId }),
    ...((managed || task.orchestration) && { expectedRevision: tx.board.boardRevision }),
    managedDispatch: managed,
    ...(managed && { capacity }),
    requiredResources: {
      paths: resources.filter(row => row.kind === 'path').length,
      named: resources.filter(row => row.kind === 'resource').length,
    },
    nextStep: repairStep(managed, capacity),
  };
}

function repairStep(managed, capacity) {
  if (!managed) return 'Supply a fresh claim credential and the reason and evidence for repair.';
  if (!capacity.remaining) return 'Reconcile pending IDs through dispatch-status before retrying.';
  return 'Confirm the original worker is available and observe the current workspace pins before repair.';
}

/** Honor the entire goal's horizon and WIP policy before allocating just the repair seat. */
function selectGoalRepair(tx, task, worker, input) {
  requireRepair(Number.isSafeInteger(input.expectedRevision), 'INVALID_INPUT',
    'Goal repair requires a current Board revision.');
  const inline = worker.mode === 'lead-inline';
  const plan = previewGoal(tx, {
    goalId: task.orchestration.goalId, expectedRevision: input.expectedRevision,
    leadAvailable: inline, slots: inline ? [] : [{ role: worker.role, workerId: worker.id }],
  });
  const selected = plan.selected.find(row =>
    row.id === task.id && row.workerId === worker.id && row.action === (inline ? 'lead' : 'assign'));
  requireRepair(selected, 'CONFLICT', 'The goal scheduler did not select this original repair seat.');
  return selected;
}

/** Prepare a fresh handoff using exactly one eligible, observed seat on the original contract. */
function dispatchRepair(tx, task, worker, input, context, mutate, goalSelection) {
  const { attemptId, expectedRevision, capacityObservation } = input;
  requireRepair(worker.executorKey && worker.principal?.hostId === worker.hostId,
    'UNAUTHORIZED', 'Managed repair requires the original observed host principal.');
  requireRepair(nonempty(attemptId) && Number.isSafeInteger(expectedRevision) &&
    capacityObservation?.available === true && references(capacityObservation.evidenceRefs),
    'INVALID_INPUT', 'Managed repair requires a new attempt and an available host observation.');
  const dispatch = { ...input, taskIds: [task.id], slot: 0,
    slots: [{ role: worker.role, workerId: worker.id }] };
  if (goalSelection) inviteSelection(tx, dispatch, goalSelection);
  else mutate(tx, 'dispatch-next', dispatch, context);
  mutate(tx, 'record-dispatch', { ...dispatch, status: 'known' }, context);
}

/** Reacquire for the stopped, released author under the exact existing grant. The authenticated
 * mutation caller owns the transaction. Any dispatch, path or claim denial rolls back the temporary
 * open state, evidence invalidation, reservations, and dispatch records together.
 */
export function resumeRepair(tx, input, context, mutate) {
  requireRepair(!tx.board.recoveryRequired, 'RECOVERY_REQUIRED',
    'Reconcile restored work before requesting repair.');
  const task = tx.tasks.get(input.taskId);
  requireRepair(task, 'NOT_FOUND', 'Task does not exist.');
  requireRepair(task.taskRevision === input.taskRevision &&
    task.inputRevision === input.expectedInputRevision, 'CONFLICT', 'Repair input revision changed.');
  requireRepair(task.approvalRevision === input.expectedApprovalRevision,
    'UNAUTHORIZED', 'Repair requires the exact current approval.');
  requireRepair(nonempty(input.reason) && references(input.evidenceRefs),
    'INVALID_INPUT', 'Repair requires a reason and evidence references.');

  requireRepair(!task.questionHold && !hasPendingHumanStep(tx.board, task), 'QUESTION_PENDING',
    'Resolve the current approval or human step before repair.');

  const owner = stoppedOwner(tx, task);
  requireRepair(owner, 'RESOURCE_REACQUIRE_REQUIRED',
    'Repair requires a current stopped submission and released original allocation.');
  const { submission, previous, worker, managed } = owner;
  // Native direct dispatch must hand off to a separately authenticated worker claim.
  requireRepair(!(managed && worker.mode === 'direct'), 'RECOVERY_REQUIRED',
    'Managed direct work requires a separate authenticated worker claim.');
  requireRepair(input.workerId === worker.id && (input.hostId ?? null) === (worker.hostId ?? null) &&
    input.role === worker.role, 'UNAUTHORIZED', 'Only the original worker can resume repair.');
  const grant = tx.grants.get(compositeId(task.id, worker.id));
  requireRepair(grant?.executionMode === worker.mode, 'UNAUTHORIZED',
    'Repair requires the unchanged grant transport.');
  currentExecutionEligibility(tx, task, { worker, grant, record: previous, requireGrant: true });
  currentExecutionEligibility(tx, task, { worker, grant, record: submission, requireGrant: true });
  verifyAssignedReads(tx, task, previous);

  requireRepair(!(tx.board.dispatchAttempts ?? []).some(attempt =>
    attempt.taskId === task.id && inFlight(attempt)), 'RECOVERY_REQUIRED',
    'Reconcile the existing host invitation before repair.');
  requireRepair(typeof input.claimToken === 'string' && /^[a-fA-F0-9]{64,}$/.test(input.claimToken),
    'INVALID_INPUT', 'Repair requires a fresh claim credential.');
  const tokenHash = createHash('sha256').update(input.claimToken).digest('hex');
  requireRepair(!tx.assignments.list({ taskId: task.id }).some(row => row.tokenHash === tokenHash),
    'INVALID_INPUT', 'Repair cannot reuse a previous claim credential.');

  if (managed) {
    requireRepair(dispatchCapacity(tx.board.dispatchAttempts).remaining > 0,
      'LIMIT_EXCEEDED', 'Reconcile pending IDs through dispatch-status before retrying.');
  }

  // Invalidate the old freeze, but keep the manual route requirement. The old request
  // stays bound to that freeze until the Lead explicitly prepares fresh manual acceptance.
  invalidateOutputs(tx, task);
  task.state = 'open';
  tx.tasks.put(task);

  const goalSelection = task.orchestration ? selectGoalRepair(tx, task, worker, input) : null;
  if (managed) dispatchRepair(tx, task, worker, input, context, mutate, goalSelection);
  const inline = worker.mode === 'lead-inline';
  if (inline && goalSelection) {
    verifyDispatchInputs(tx, goalSelection, input.workspaceChecks);
    context = { ...context, scheduledLead: task.id };
  }
  const operation = inline ? 'lead-inline-assign' : 'assign';
  const repaired = mutate(tx, operation, {
    ...input, approvalRevision: task.approvalRevision,
  }, context);
  const event = {
    taskId: task.id, actorId: input.actorId, previousAssignmentId: previous.id,
    assignmentId: repaired.assignment.id, invalidatedSubmissionId: submission.id,
    reason: input.reason, evidenceRefs: input.evidenceRefs,
  };
  tx.audit('resume-repair', event);
  tx.change('resume-repair', event);
  return repaired;
}
