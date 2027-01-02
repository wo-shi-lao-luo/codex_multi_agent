/** Derive historical checks for goal status without changing evidence or dependency validity. */
import { isDeepStrictEqual } from 'node:util';
import { requireIndependentChecks } from '../coordination/execution-evidence.mjs';
import { BoardError } from '../domain/errors.mjs';
import { consumableResult } from '../domain/graph.mjs';

function released(tx, task, held) {
  return !held.has(task.id) && task.cleanupPending === false && !task.questionHold &&
    !task.blocker && !task.replan?.pending && task.humanStep?.state !== 'pending' &&
    !tx.assignments.list({ taskId: task.id, active: true }).length &&
    !tx.reservations.list({ taskId: task.id, active: true }).length;
}

// A coverage label or checker kind alone cannot prove two checks had the same obligations.
function obligations(task) {
  return {
    outcome: task.outcome, sourceRefs: task.sourceRefs, acceptanceRefs: task.acceptanceRefs,
    scope: task.scope, resources: task.resources, workspaceId: task.workspaceId,
    acceptancePolicy: task.acceptancePolicy, responsibilities: task.responsibilities,
    requiredSkills: task.requiredSkills,
  };
}

function subjectInput(record, subjectId) {
  return record?.inputBindings?.find(binding => binding.taskId === subjectId &&
    binding.gate === 'frozen-submission');
}

// Use the old immutable acceptance and its submission. A stale card without a prior accepted
// check could represent work that still needs attention, even when another tester finished.
function historicalCheck(tx, task) {
  const accepted = task.acceptedResult;
  const submission = tx.submissions.get(accepted?.submissionId);
  const subject = subjectInput(submission, task.verification.subjectTaskId);
  if (submission?.taskId !== task.id || submission.freezeValid !== false ||
      !submission.actualExecutor?.executorKey || !submission.writesStopped ||
      !submission.processStopped || !Number.isSafeInteger(subject?.gateRevision) ||
      subject.gateRevision < 1 || !Number.isSafeInteger(submission.executionRevision) ||
      !Number.isSafeInteger(submission.freezeRevision) ||
      !Number.isSafeInteger(accepted.resultRevision)) return null;

  // Normal subject invalidation increments all three counters once. Reject unrelated later
  // invalidations and changed check contracts rather than guessing which event made it stale.
  if (submission.boundTaskInputRevision !== task.inputRevision ||
      submission.approvalRevision !== task.approvalRevision ||
      accepted.boundTaskInputRevision !== submission.boundTaskInputRevision ||
      accepted.executionRevision !== submission.executionRevision ||
      !isDeepStrictEqual(accepted.inputBindings, submission.inputBindings) ||
      task.executionRevision !== submission.executionRevision + 1 ||
      task.freezeRevision !== submission.freezeRevision + 1 ||
      task.resultRevision !== accepted.resultRevision + 1) return null;
  return { subject, submission };
}

// Only a check actually used to accept the current subject can retire a stale status item.
function currentChecks(tx, subject, tasks, held) {
  if (subject.state !== 'closed' || !released(tx, subject, held) ||
      !subject.acceptedResult?.checkBindings?.length || !consumableResult(tx, subject)) return [];

  const { submissionId, checkBindings } = subject.acceptedResult;
  const submission = tx.submissions.get(submissionId);
  let verified;
  try {
    verified = requireIndependentChecks(tx, subject, submission, checkBindings);
  } catch (error) {
    if (!(error instanceof BoardError)) throw error;
    return [];
  }
  return verified.flatMap(binding => {
    const task = tasks.get(binding.taskId);
    const evidence = tx.submissions.get(binding.submissionId);
    if (task?.orchestration.kind !== 'verification' || task.scope.write.length ||
        !released(tx, task, held)) return [];
    return [{ task, binding, evidence }];
  });
}

/** Return stale check IDs paired with their unambiguous, currently accepted replacement.
 * `tasks` is one goal's active records and `stale` is its ordinary reconcile list before filtering.
 * This read-only projection does not satisfy gates, release resources or rewrite old submissions.
 */
export function supersededChecks(tx, tasks, stale, held) {
  if (!stale.some(task => task.verification)) return [];
  const byId = new Map(tasks.map(task => [task.id, task]));
  const acceptedCheckIds = new Set(tx.tasks.list().flatMap(task =>
    (task.acceptedResult?.checkBindings ?? []).map(binding => binding.taskId)));
  const currentBySubject = new Map();
  const pairs = [];
  for (const old of stale) {
    const subject = byId.get(old.verification?.subjectTaskId);
    if (!subject || old.orchestration.kind !== 'verification' || old.state !== 'closed' ||
        old.scope.write.length || !released(tx, old, held)) continue;
    const historical = historicalCheck(tx, old);
    if (!historical || subject.freezeRevision <= historical.subject.gateRevision) continue;

    // Status must not suppress work elsewhere which still depends on this exact check card.
    if (acceptedCheckIds.has(old.id) || tx.dependencies.list({ dependsOnTaskId: old.id }).length) {
      continue;
    }

    if (!currentBySubject.has(subject.id)) {
      currentBySubject.set(subject.id, currentChecks(tx, subject, byId, held));
    }
    const otherInputs = historical.submission.inputBindings.filter(row => row !== historical.subject);
    const matches = currentBySubject.get(subject.id).filter(({ task, evidence }) =>
      task.verification.kind === old.verification.kind &&
      isDeepStrictEqual(obligations(old), obligations(task)) &&
      isDeepStrictEqual(otherInputs, evidence.inputBindings.filter(row => row.taskId !== subject.id)));
    if (matches.length !== 1) continue;

    const [replacement] = matches;
    pairs.push({
      taskId: old.id, replacementTaskId: replacement.task.id, subjectTaskId: subject.id,
      checkId: replacement.binding.checkId, previousFreezeRevision: historical.subject.gateRevision,
      replacementFreezeRevision: subject.freezeRevision,
    });
  }
  return pairs.filter(pair => !pairs.some(other => other !== pair &&
    pair.replacementTaskId === other.replacementTaskId &&
    pair.previousFreezeRevision === other.previousFreezeRevision));
}
