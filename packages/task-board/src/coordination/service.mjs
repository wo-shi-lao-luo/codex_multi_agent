import { assignmentOutput } from '../domain/identity.mjs';
/** Role-neutral coordination rules. Storage owns SQL; every mutation runs in one short unit of work. */
import { recheckStart, recheckFinish } from './recheck.mjs';
import { developerReceipt, setDeveloperDefaults } from '../domain/delivery.mjs';
import { createHash, randomUUID, timingSafeEqual } from 'node:crypto';
import { busyExecutor } from '../domain/dispatch-state.mjs';
import { resourcesAvailable } from './resources.mjs';
import { schedule, dispatchNext, dispatchView } from './schedule.mjs';
import { dispatchBind, dispatchStatus, idleCandidates, replayDispatchBind } from './dispatch-helpers.mjs';
import { recordPhase } from './dispatch-metrics.mjs';
import { replan } from './replan.mjs';
import { retireWorkspace } from './workspace-retirement.mjs';
import { preflightWorkspace } from './workspace-preflight.mjs';
import { BoardError } from '../domain/errors.mjs';
import { compositeId } from '../domain/identity.mjs';
import { dependenciesReady, consumeDependencies, consumableResult, validateDependencyInputs }
  from '../domain/graph.mjs';
import { lifecycle, lifecycleOperations } from './lifecycle.mjs';
import { currentExecutionEligibility, currentAuthorization, executionBinding } from '../domain/execution.mjs';
import { questionOperations, questionMutation, effectivePending, projectQuestion, questionPolicy,
  assertNoBackpressure } from '../questions/service.mjs';
import { blocksExecution } from '../questions/service.mjs';
import { recordDispatch, dispatchUnknown, consumeDispatch, verifyAssignedReads } from './dispatch.mjs';
import { compactQuery, readiness, snapshotContext } from './projection.mjs';
import { validateSourceRefs, requireCurrentSources, observeSources, resetSourceObservation }
  from '../sources/adapter.mjs';
import { executorIdentity, executorBinding, roleEligible, validateExecutionContract,
  readOnlyRole, requireWorkerScope } from '../domain/executor.mjs';
import { requireIndependentChecks } from './execution-evidence.mjs';
import { acceptanceEvidence, manualConfirmationView, preparedManualAcceptance,
  recordAcceptance, requestManualAcceptance } from './acceptance.mjs';
import { replayHumanStepRequest, requestHumanStep, requireHumanStepCleared, waitingForAgentPhase }
  from './human-step.mjs';
import { assertWorkspaceBinding, verifyWorkspaceRoot, workspaceBindings, MAX_WORKSPACES,
  beginWorkspaceObservation, finishWorkspaceObservation, discardWorkspaceObservation }
  from '../storage/workspaces.mjs';
import { collectTaskWorkspaceIds, normalizeWorkspaceScope, scopeResourceKey, requireExecutionCwd,
  normalizeScope } from '../domain/workspace-scope.mjs';
import { validateSessionProfile } from '../domain/session.mjs';
import { syncTask, replaySync } from './team-sync.mjs';
import { resumeRepair, repairOptions } from './repair.mjs';
import { orchestrate, preview } from '../orchestration/engine.mjs';

/** Produce a one-way credential/request digest; callers never persist the raw credential. */
export const hash = value => createHash('sha256').update(value).digest('hex');

/** Public projections remove authentication material at every nesting level. */
export function redact(value) {
  if (Array.isArray(value)) return value.map(redact);
  if (!value || typeof value !== 'object') return value;
  return Object.fromEntries(Object.entries(value)
    .filter(([key]) => !/token|secret/i.test(key)).map(([key, item]) => [key, redact(item)]));
}

/** Caller-generated credentials must have at least 32 bytes of encoded material. */
export function tokenHash(value) {
  requireValue(typeof value === 'string' && /^[a-fA-F0-9]{64,}$/.test(value),
    'INVALID_INPUT', 'Credential must contain at least 32 bytes encoded as hex.');
  return hash(value);
}

function requireValue(condition, code, message) {
  if (!condition) throw new BoardError(code, message);
}

function authenticate(supplied, expected) {
  const actual = hash(typeof supplied === 'string' ? supplied : '');
  requireValue(typeof expected === 'string' && expected.length === actual.length &&
    timingSafeEqual(Buffer.from(actual), Buffer.from(expected)), 'UNAUTHORIZED', 'Invalid credential.');
}

/** Fresh inline claims and receipt replays require the same explicitly approved task revision. */
function requireInlineApproval(tx, input) {
  requireValue(tx.tasks.get(input.taskId)?.approvalRevision === input.approvalRevision,
    'UNAUTHORIZED', 'Inline assignment requires the exact approved revision.');
}

/** A historical success receipt cannot reauthorize a revoked actor or released assignment. */
export function authorizeReplay(tx, operation, input, result, context = {}) {
  resetSourceObservation(tx);
  let worker = authority(tx, input,
    !['claim', 'submit', 'report', 'block', 'ask', 'ack-answer'].includes(operation));
  // A lost response requires reconciliation. Replaying a durable intent must never invite a second worker.
  if (operation === 'resume-repair' || operation.startsWith('orchestrate-') || operation === 'recheck-start' || operation === 'recheck-finish') {
    throw new BoardError('CONFLICT', 'Read the current task and dispatch status before retrying.');
  }
  if (operation === 'dispatch-next') throw new BoardError('CONFLICT', 'Read pending dispatches before retrying.');
  if (operation === 'sync-task') return replaySync(tx, input, result, context, authorizeReplay);
  if (operation === 'dispatch-bind') return replayDispatchBind(tx, input, result, context, authorizeReplay);
  if (operation === 'bind-lead-principal') {
    requireValue(tx.workers.get(tx.board.leadId)?.executorKey === result.worker.executorKey,
      'CONFLICT', 'The observed Lead principal no longer matches the binding receipt.');
    return;
  }
  if (['lead-inline-assign', 'lead-inline-report'].includes(operation)) {
    worker = tx.workers.get(tx.board.leadId);
    requireValue(worker?.mode === 'lead-inline', 'UNAUTHORIZED', 'Registered inline Lead required.');
    if (operation === 'lead-inline-assign') {
      requireInlineApproval(tx, input);
    }
    operation = operation === 'lead-inline-assign' ? 'claim' : input.action;
  }
  if (operation === 'assign' || ['lead-proxy-report', 'lead-record-report'].includes(operation) ||
    input.actorId === tx.board.leadId && input.reportedByWorkerId &&
      ['ask', 'ack-answer'].includes(operation)) {
    worker = tx.workers.get(operation === 'assign' ? input.workerId : input.reportedByWorkerId);
    requireValue(worker, 'STALE_ASSIGNMENT', 'The actual registered reporter no longer exists.');
    operation = operation === 'assign' ? 'claim' :
      ['lead-proxy-report', 'lead-record-report'].includes(operation) ? input.action : operation;
  }
  requireHumanStepCleared(tx, operation, input);
  if (operation === 'grant') {
    const task = tx.tasks.get(input.taskId);
    const registered = tx.workers.get(input.workerId);
    workspaceBindings(tx, collectTaskWorkspaceIds(task, tx));
    currentAuthorization(task, { worker: registered,
      grant: tx.grants.get(compositeId(input.taskId, input.workerId)), requireGrant: true });
    return;
  }
  if (operation === 'transfer') {
    const assignment = tx.assignments.get(result.assignment?.id);
    requireValue(assignment?.active && assignment.generation === tx.board.generation,
      'STALE_ASSIGNMENT', 'Transferred allocation is no longer current.');
    authenticate(input.newClaimToken, assignment.tokenHash);
    const task = tx.tasks.get(assignment.taskId);
    verifyAssignedReads(tx, task, assignment);
    currentExecutionEligibility(tx, task, { worker: tx.workers.get(assignment.workerId),
      grant: tx.grants.get(compositeId(task.id, assignment.workerId)),
      record: assignment, requireGrant: true, requireActive: true });
    return;
  }
  if (operation === 'workspace-register') {
    assertWorkspaceBinding(tx, input.workspace.id);
    return;
  }
  if (operation === 'request-manual-acceptance') {
    const task = tx.tasks.get(input.taskId);
    requireValue(task?.manualAcceptance?.operationId === input.operationId, 'CONFLICT',
      'The manual confirmation request is no longer current.');
    preparedManualAcceptance(tx, task);
    return;
  }
  if (operation === 'request-human-step') return replayHumanStepRequest(tx, input);
  if (operation === 'accept') {
    const task = tx.tasks.get(input.taskId);
    const evidence = tx.submissions.get(result.task.acceptedResult?.submissionId);
    requireValue(task?.resultValid && consumableResult(tx, task) &&
      task.resultRevision === result.task.resultRevision &&
      evidence?.freezeValid, 'DEPENDENCY_BLOCKED', 'The accepted result is no longer current.');
    currentExecutionEligibility(tx, task, { record: evidence });
    requireIndependentChecks(tx, task, evidence, input.checkResults);
    return;
  }
  if (input.actorId === tx.board.leadId && !input.reportedByWorkerId &&
    ['ask', 'ack-answer'].includes(operation)) worker = tx.workers.get(tx.board.leadId);
  if (['ask', 'ack-answer', 'answer'].includes(operation)) {
    const question = tx.questions.get(input.questionId ?? result.question?.id);
    if (operation === 'answer' && question?.answerRevision === result.question.answerRevision) {
      const answer = tx.answers.get(compositeId(question.id, question.answerRevision));
      if (answer?.resolvedHold && answer.generation === tx.board.generation) {
        // Clearing the old hold may itself make that old thread stale. Its immutable resolution
        // remains replayable while current identity and material contract bindings still match.
        currentExecutionEligibility(tx, tx.tasks.get(question.taskId), { record: answer });
        return;
      }
    }
    requireValue(question && projectQuestion(tx, question).state !== 'stale',
      'STALE_ASSIGNMENT', 'The question execution is no longer current.');
    if (operation !== 'ask') {
      requireValue(question.answerRevision === result.question.answerRevision,
        'CONFLICT', 'The historical answer has been superseded.');
    }
    if (operation === 'answer') return;
  }
  if (!['claim', 'submit', 'report', 'block', 'ask', 'ack-answer'].includes(operation)) return;
  const id = operation === 'claim' ? result.assignment?.id : input.assignmentId;
  const assignment = tx.assignments.get(id);
  requireValue(assignment?.active && assignment.workerId === worker?.id &&
    assignment.generation === tx.board.generation &&
    assignment.boundTaskInputRevision === tx.tasks.get(assignment.taskId)?.inputRevision,
    'STALE_ASSIGNMENT',
    'The original assignment is no longer current.');
  authenticate(input.claimToken, assignment.tokenHash);
  const task = tx.tasks.get(assignment.taskId);
  if (worker?.mode === 'direct') requireExecutionCwd(tx, task, context.cwd);
  if (operation === 'claim') verifyAssignedReads(tx, task, assignment);
  // A receipt describes historical success. Later phases do not revoke a still-current allocation;
  // current credentials and immutable input bindings below remain the replay authority boundary.
  currentExecutionEligibility(tx, task, { worker,
    grant: tx.grants.get(compositeId(task.id, worker.id)), record: assignment,
    requireGrant: true, requireActive: true,
    allowApprovalHold: ['ask', 'ack-answer'].includes(operation) });
}

/** Authorize the real actor; a proxy report is permitted only through the current Lead. */
function authority(tx, input, leadOnly = false) {
  if (input.actorId === tx.board.leadId) {
    authenticate(input.leadToken, tx.board.leadTokenHash);
    return null;
  }
  requireValue(!leadOnly, 'UNAUTHORIZED', 'Lead authority is required.');
  const worker = tx.workers.get(input.actorId);
  requireValue(worker && worker.mode === 'direct' && worker.capabilities.includes('write'),
    'UNAUTHORIZED', 'A registered direct writer is required.');
  authenticate(input.workerToken, worker.tokenHash);
  return worker;
}


/** Dependency readiness distinguishes frozen input from accepted results. */
function dependencyReady(tx, task) {
  return dependenciesReady(tx, task);
}

/** Enforce per-task compare-and-swap inside the write transaction, independent of board traffic. */
function taskAtRevision(tx, input) {
  const task = tx.tasks.get(input.taskId);
  requireValue(task, 'NOT_FOUND', 'Task does not exist.');
  requireValue(task.taskRevision === input.taskRevision, 'CONFLICT', 'Task revision changed.');
  return task;
}

/** Apply a single authorized operation; receipt/event/board CAS are handled by storage. */
export function mutate(tx, operation, input, context = {}) {
  resetSourceObservation(tx);
  requireValue(!Object.hasOwn(input, 'lastReportAt'), 'INVALID_INPUT', 'Report time is server-owned.');
  const leadOnly = !['claim', 'submit', 'report', 'block', 'ask', 'ack-answer'].includes(operation);
  let worker = authority(tx, input, leadOnly);
  if (['orchestrate-start', 'orchestrate-next', 'orchestrate-bind', 'orchestrate-result'].includes(operation)) {
    return orchestrate(tx, operation, input, context, mutate);
  }
  if (operation === 'resume-repair') return resumeRepair(tx, input, context, mutate);
  if (operation === 'recheck-start') return recheckStart(tx, input, context, mutate);
  if (operation === 'recheck-finish') return recheckFinish(tx, input, context, mutate);
  if (operation === 'dispatch-bind') return dispatchBind(tx, input, context, mutate);
  if (operation === 'replan-apply') return replan(tx, input, mutate, true);
  if (operation === 'sync-task') {
    const result = syncTask(tx, input, context, mutate);
    const event = { taskId: result.task.id, action: input.action,
      taskRevision: result.task.taskRevision, actorId: input.actorId,
      workerId: result.assignment?.workerId ?? input.workerId ?? null,
      assignmentId: result.assignment?.id ?? input.assignmentId ?? null };
    tx.audit('sync-task', event);
    tx.change('sync-task', event);
    return result;
  }
  const provenance = { actorId: input.actorId };
  if (input.actorId === tx.board.leadId && ['ask', 'ack-answer'].includes(operation) && !input.reportedByWorkerId) {
    worker = tx.workers.get(tx.board.leadId) ?? null;
  }
  if (['lead-inline-assign', 'lead-inline-report'].includes(operation)) {
    authority(tx, input, true);
    worker = tx.workers.get(tx.board.leadId);
    requireValue(worker?.mode === 'lead-inline', 'UNAUTHORIZED', 'Registered inline Lead required.');
    if (operation === 'lead-inline-assign') {
      requireInlineApproval(tx, input);
      if (tx.tasks.get(input.taskId)?.orchestration && context.scheduledLead !== input.taskId) {
        throw new BoardError('CONFLICT', 'Claim approved Lead work through orchestrate-next.');
      }
    }
    if (operation === 'lead-inline-report') {
      requireValue(['report', 'block', 'submit'].includes(input.action), 'INVALID_INPUT', 'Unknown inline action.');
    }
    operation = operation === 'lead-inline-assign' ? 'claim' : input.action;
  }
  if (operation === 'assign' || ['lead-proxy-report', 'lead-record-report'].includes(operation) ||
    input.actorId === tx.board.leadId && input.reportedByWorkerId &&
      ['ask', 'ack-answer'].includes(operation)) {
    authority(tx, input, true);
    worker = tx.workers.get(operation === 'assign' ? input.workerId : input.reportedByWorkerId);
    requireValue(worker, 'UNAUTHORIZED', 'The actual registered worker is required.');
    const task = tx.tasks.get(input.taskId);
    if (worker.mode === 'lead-proxy') {
      requireValue(operation !== 'lead-record-report', 'UNAUTHORIZED', 'Proxy workers require proxy transport.');
      requireValue(task && task.scope.write.length === 0,
        'UNAUTHORIZED', 'Read-only proxy work cannot have a write scope.');
      requireValue(worker.capabilities.includes('read'),
        'UNAUTHORIZED', 'worker.capabilities must include read for read-only proxy work.');
    } else if (worker.mode === 'lead-recorded') {
      requireValue(operation !== 'lead-proxy-report', 'UNAUTHORIZED', 'Recorded workers require recorded transport.');
      requireValue(worker.capabilities.includes('write') &&
        (operation === 'assign' || input.reportEvidenceRefs?.length),
        'UNAUTHORIZED', 'Recorded work requires observed permission and report evidence.');
      provenance.reportEvidenceRefs = input.reportEvidenceRefs ?? [];
    } else {
      requireValue(operation === 'assign' && worker.mode === 'direct' &&
        worker.capabilities.includes('write'), 'UNAUTHORIZED',
      'Proxy transport requires a proxy worker; direct assignments require observed write capability.');
    }
    Object.assign(provenance, { proxyWriterId: input.actorId, reportedByWorkerId: worker.id,
      reportedByRole: worker.role, reportedByHostId: worker.hostId });
    if (operation === 'assign') operation = 'claim';
    else if (['lead-proxy-report', 'lead-record-report'].includes(operation)) {
      requireValue(['report', 'block', 'submit'].includes(input.action),
        'INVALID_INPUT', 'Unknown proxy report action.');
      operation = input.action;
    }
  }
  if (worker?.mode === 'direct' && ['claim', 'submit', 'report', 'block', 'ask', 'ack-answer'].includes(operation)) {
    requireExecutionCwd(tx, tx.tasks.get(input.taskId), context.cwd);
  }
  const result = mutateAuthorized(tx, operation, input, worker, provenance, context);
  if (provenance.reportedByWorkerId) {
    tx.audit('proxy-report', { taskId: input.taskId, ...provenance });
  }
  return result;
}

/** Apply already authenticated actor context; only the wrapper chooses proxy transport. */
function mutateAuthorized(tx, operation, input, worker, provenance, context) {
  requireValue(!tx.board.recoveryRequired || operation === 'recover', 'RECOVERY_REQUIRED',
    'Restored state requires explicit reconciliation before any new coordination writes.');
  requireHumanStepCleared(tx, operation, input);
  if (questionOperations.has(operation)) {
    return questionMutation(tx, operation, input, worker, { authenticate, provenance });
  }
  if (operation === 'dispatch-next') return dispatchNext(tx, input, context.returningCheckerTask);
  if (operation === 'record-dispatch') return recordDispatch(tx, input);
  if (operation === 'bind-lead-principal') {
    requireValue(input.expectedBoardRevision === tx.board.boardRevision,
      'CONFLICT', 'Board revision changed before principal binding.');
    const registered = tx.workers.get(tx.board.leadId);
    requireValue(registered?.role === 'lead' && registered.mode === 'lead-inline',
      'UNAUTHORIZED', 'Only the registered inline Lead can receive a forward principal binding.');
    requireValue(registered.principal == null && registered.executorKey == null,
      'CONFLICT', 'A known Lead principal cannot be replaced.');
    const identity = executorIdentity({ principal: input.principal, runtimeIdentity: registered.runtimeIdentity });
    requireValue(identity.principal && identity.executorKey, 'INVALID_INPUT', 'An observed principal is required.');
    const profile = tx.board.sessionProfile;
    requireValue(!profile || profile.hostId === identity.principal.hostId &&
      profile.mainSessionId === identity.principal.agentId,
    'UNAUTHORIZED', 'Observed Lead principal must match the bound host and main session.');
    const record = { ...registered, ...identity };
    tx.workers.put(record);
    tx.audit('lead-principal-bound', { workerId: record.id, principal: record.principal,
      executorKey: record.executorKey, historicalEvidenceChanged: false });
    return { worker: redact(record) };
  }
  if (lifecycleOperations.has(operation)) {
    return lifecycle(tx, operation, input, { requireValue, taskAtRevision, tokenHash,
      normalizeScope, resourcesAvailable, redact });
  }
  if (operation === 'workspace-retire') return retireWorkspace(tx, input);
  if (operation === 'workspace-register') {
    const item = input.workspace;
    requireValue(item && typeof item.id === 'string' && /^[a-z][a-z0-9-]{0,63}$/.test(item.id) &&
      typeof item.root === 'string', 'INVALID_INPUT', 'Workspace ID and root required.');
    requireValue(!tx.board.workspaces.some(record => record.id === item.id) &&
      !tx.board.retiredWorkspaceIds?.includes(item.id) &&
      tx.board.workspaces.length < MAX_WORKSPACES, 'CONFLICT', 'Workspace exists or registry is full.');
    const workspace = { id: item.id, revision: 1, status: 'active',
      ...verifyWorkspaceRoot(tx.board.projectRoot, item.root) };
    tx.board.workspaces.push(workspace);
    assertWorkspaceBinding(tx, workspace.id);
    return { workspace };
  }
  if (operation === 'register') {
    const item = input.worker;
    requireValue(item && item.id && item.role &&
      ['direct', 'lead-proxy', 'lead-recorded', 'lead-inline'].includes(item.mode) && Array.isArray(item.capabilities),
      'INVALID_INPUT', 'Worker identity and observed permissions are required.');
    requireValue(!tx.workers.get(item.id), 'CONFLICT', 'Worker already exists.');
    requireValue(item.mode !== 'lead-inline' || item.id === tx.board.leadId && item.role === 'lead',
      'UNAUTHORIZED', 'Inline identity must be the real Lead.');
    requireValue(!readOnlyRole(item.role) || !item.capabilities.includes('write'),
      'UNAUTHORIZED', 'Registered role cannot acquire production write permission.');
    const record = { ...executorIdentity(item), id: item.id, hostId: item.hostId, role: item.role,
      mode: item.mode, capabilities: item.capabilities };
    tx.workers.put({ ...record, tokenHash: ['lead-inline', 'lead-recorded'].includes(item.mode) ?
      null : tokenHash(item.workerToken) });
    return { worker: redact(record) };
  }
  if (operation === 'add') {
    const item = input.task;
    requireValue(item?.allowLeadInline === undefined || typeof item.allowLeadInline === 'boolean',
      'INVALID_INPUT', 'Inline opt-in must be boolean.');
    requireValue(item && item.id && item.title && item.outcome && item.sourceRefs?.length &&
      item.acceptanceRefs?.length && item.eligibleRoles?.length,
      'INVALID_INPUT', 'Task identity, outcome, source, acceptance and roles are required.');
    requireValue(!tx.tasks.get(item.id), 'CONFLICT', 'Task already exists.');
    validateSourceRefs(item.sourceRefs);
    requireValue(Array.isArray(item.scope?.write ?? []) && Array.isArray(item.scope?.read ?? []) &&
      Array.isArray(item.resources ?? []) && Array.isArray(item.dependencies ?? []) &&
      Array.isArray(item.eligibleRoles) && Array.isArray(item.sourceRefs) &&
      Array.isArray(item.acceptanceRefs), 'INVALID_INPUT', 'Task lists must be arrays.');
    const write = (item.scope?.write ?? []).map(value => normalizeWorkspaceScope(tx, item, value, normalizeScope));
    const read = (item.scope?.read ?? []).map(value =>
      normalizeWorkspaceScope(tx, item, value, normalizeScope));
    const task = { id: item.id, title: item.title, outcome: item.outcome,
      // The legacy add command cannot bypass managed dispatch after adoption.
      ...(tx.board.managedDispatch && { dispatchRequired: true }),
      sourceRefs: item.sourceRefs, acceptanceRefs: item.acceptanceRefs,
      requiredSkills: item.requiredSkills ?? [], responsibilities: item.responsibilities ?? [],
      allowLeadInline: item.allowLeadInline === true, workspaceId: item.workspaceId ?? 'main',
      acceptancePolicy: item.acceptancePolicy ?? { requiredChecks: [] }, verification: item.verification ?? null,
      eligibleRoles: item.eligibleRoles, priority: item.priority ?? 0,
      ...(item.sharedCheckoutWrites !== undefined && { sharedCheckoutWrites: item.sharedCheckoutWrites }),
      ...(item.estimateMinutes !== undefined && { estimateMinutes: item.estimateMinutes }),
      scope: { read, write }, state: 'planned', phase: 'planned',
      taskRevision: 1, approvalRevision: 0, inputRevision: 1, inputValid: true,
      resultRevision: 0, resultValid: false, freezeRevision: 0,
      needsReconcile: false, cleanupPending: false, resources: item.resources ?? [],
      executionRevision: 1 };
    workspaceBindings(tx, collectTaskWorkspaceIds(task, tx));
    setDeveloperDefaults(task);
    validateDependencyInputs(tx, task.id, item.dependencies ?? []);
    tx.tasks.put(task);
    for (const edge of item.dependencies ?? []) {
      tx.dependencies.put({ id: compositeId(item.id, edge.taskId), taskId: item.id,
        dependsOnTaskId: edge.taskId, gate: edge.gate });
    }
    validateExecutionContract(task, tx);
    const resources = [
      ...read.map(value => ({ kind: 'path', key: scopeResourceKey(tx, task, value), mode: 'shared' })),
      ...write.map(value => ({ kind: 'path', key: scopeResourceKey(tx, task, value), mode: 'exclusive' })),
    ];
    for (const resource of item.resources ?? []) {
      requireValue(resource.kind === 'resource' && typeof resource.key === 'string' &&
        resource.key.length > 0 && ['shared', 'exclusive'].includes(resource.mode),
        'INVALID_INPUT', 'Invalid named resource.');
      resources.push(resource);
    }
    for (const resource of resources) {
      tx.taskResources.put({ ...resource, id: randomUUID(), taskId: item.id });
    }
    return { task };
  }
  if (operation === 'grant') {
    const task = tx.tasks.get(input.taskId);
    const registered = tx.workers.get(input.workerId);
    requireValue(task && registered && task.approvalRevision === input.approvalRevision &&
      roleEligible(task, registered), 'UNAUTHORIZED', 'Grant scope is not applicable.');
    requireValue(!task.scope.write.length || registered.capabilities.includes('write') &&
      registered.mode !== 'lead-proxy', 'UNAUTHORIZED', 'Worker cannot receive production write scope.');
    requireWorkerScope(task, registered);
    currentAuthorization(task);
    requireCurrentSources(tx, task);
    const approvedResponsibilities = input.approvedResponsibilities ?? task.responsibilities ?? [];
    requireValue(Array.isArray(approvedResponsibilities) && approvedResponsibilities.every(value =>
      (task.responsibilities ?? []).includes(value)), 'UNAUTHORIZED', 'Responsibilities exceed task contract.');
    requireValue(input.executionMode === undefined || input.executionMode === registered.mode,
      'UNAUTHORIZED', 'Grant mode differs from registered executor.');
    const grant = { executionMode: registered.mode, approvedResponsibilities,
      workspaceBindings: workspaceBindings(tx, collectTaskWorkspaceIds(task, tx)), id: compositeId(input.taskId, input.workerId), taskId: input.taskId,
      workerId: input.workerId, approvalRevision: input.approvalRevision, revoked: false };
    tx.grants.put(grant);
    return { grant };
  }
  const task = taskAtRevision(tx, input);
  if (operation === 'approve') {
    requireCurrentSources(tx, task);
    requireValue(task.state === 'planned', 'CONFLICT', 'Only planned tasks can be approved.');
    if (!task.inputValid || task.needsReconcile) {
      throw new BoardError('DEPENDENCY_BLOCKED', 'Task input must be reconciled before approval.', {
        taskRevision: task.taskRevision, inputValid: task.inputValid, needsReconcile: task.needsReconcile,
        nextStep: 'Check upstream submissions and source-check, then reconcile before approve.',
      });
    }
    requireValue(Number.isSafeInteger(task.executionRevision) && task.executionRevision > 0,
      'DEPENDENCY_BLOCKED', 'Unknown execution format requires explicit reconciliation.');
    task.state = 'open';
    task.approvalRevision = task.taskRevision + 1;
  } else if (operation === 'claim') {
    requireValue(worker, 'UNAUTHORIZED', 'Claim requires the registered worker.');
    const grant = tx.grants.get(compositeId(task.id, worker.id));
    requireValue(grant && !grant.revoked && grant.taskId === task.id && grant.workerId === worker.id &&
      grant.approvalRevision === task.approvalRevision &&
      roleEligible(task, worker), 'UNAUTHORIZED', 'No current grant for this task.');
    requireValue(task.state === 'open' && !tx.assignments.list({ taskId: task.id, active: true }).length,
      'CONFLICT', 'Task already has an owner or is not open.');
    requireValue(task.inputValid && !task.needsReconcile && !task.cleanupPending,
      'DEPENDENCY_BLOCKED', 'Task inputs or ownership cleanup are unresolved.');
    currentExecutionEligibility(tx, task, { worker, grant, requireGrant: true });
    assertNoBackpressure(tx);
    requireValue(!task.questionHold, 'QUESTION_PENDING', 'Resolve the persistent approval hold first.');
    requireValue(!busyExecutor(tx, worker, task.id), 'CONFLICT', 'The observed executor is already working.');
    requireValue(!dispatchUnknown(tx, worker, task), 'RECOVERY_REQUIRED',
      'Resolve the related unknown dispatch before assigning a new owner.');
    requireValue(dependencyReady(tx, task), 'DEPENDENCY_BLOCKED', 'Required input is not ready.');
    requireValue(resourcesAvailable(tx, task), 'SCOPE_CONFLICT', 'A resource is reserved.');
    const assignment = { id: randomUUID(), taskId: task.id, workerId: worker.id, active: true,
      ...(task.sharedCheckoutWrites && { sharedCheckoutWrites: true }),
      tokenHash: tokenHash(input.claimToken), approvalRevision: task.approvalRevision,
      generation: tx.board.generation, ...executorBinding(worker, provenance),
      actualExecutor: executorBinding(worker, provenance), ...executionBinding(tx, task) };
    consumeDispatch(tx, task, assignment, worker);
    // Once the integration owner has actually claimed the protected paths, its normal
    // reservations replace the checkpoint guard in this same transaction.
    if (task.replan?.pending) {
      task.replan.protectedPaths = [];
      task.replan.pending = false;
    }
    assignment.outputRoot = assignmentOutput(tx.board, assignment);
    tx.assignments.put(assignment);
    consumeDependencies(tx, task);
    for (const resource of tx.taskResources.list({ taskId: task.id })) {
      tx.reservations.put({ ...resource, id: randomUUID(), assignmentId: assignment.id, active: true,
        ...((task.sharedCheckoutWrites || task.orchestration) && { coordinated: true }) });
    }
    delete task.blockedReason;
    task.blocker = null;
    task.state = 'running';
    task.phase = 'running';
    task.taskRevision++;
    tx.tasks.put(task);
    return { task, assignment: redact(assignment) };
  } else if (['submit', 'report', 'block'].includes(operation)) {
    const assignment = tx.assignments.get(input.assignmentId);
    requireValue(assignment?.active && assignment.taskId === task.id &&
      assignment.workerId === worker?.id && assignment.generation === tx.board.generation,
      'STALE_ASSIGNMENT', 'Assignment is no longer current.');
    authenticate(input.claimToken, assignment.tokenHash);
    requireValue(['running', 'blocked'].includes(task.state), 'CONFLICT', 'Task is not executing.');
    if (operation === 'submit') {
      verifyAssignedReads(tx, task, assignment);
      requireValue(!task.verification || task.scope.write.length === 0 ||
        worker.capabilities.includes('write'), 'UNAUTHORIZED', 'Verification cannot elevate write permission.');
      requireValue(!effectivePending(tx, task.id).some(question => blocksExecution(tx, question)),
        'QUESTION_PENDING', 'Resolve the blocking current-task decision before submitting.');
      currentExecutionEligibility(tx, task, { worker,
        grant: tx.grants.get(compositeId(task.id, worker.id)), record: assignment,
        requireGrant: true, requireActive: true });
      requireValue(task.inputValid && !task.needsReconcile &&
        assignment.boundTaskInputRevision === task.inputRevision && dependencyReady(tx, task),
        'DEPENDENCY_BLOCKED', 'Submission input is no longer applicable.');
      requireValue(input.evidenceRefs?.length && typeof input.inputRevision === 'string',
        'INVALID_INPUT', 'Submission requires evidence and immutable input revision.');
      const receipt = developerReceipt(task, input);
      for (const old of tx.submissions.list({ taskId: task.id })) {
        if (old.freezeValid) tx.submissions.put({ ...old, freezeValid: false });
      }
      task.freezeRevision++;
      tx.submissions.put({ id: randomUUID(), taskId: task.id, assignmentId: assignment.id, ...receipt,
        actualExecutor: { ...structuredClone(assignment.actualExecutor), provenance: structuredClone(provenance) },
        executorKey: assignment.executorKey, workspaceBindings: assignment.workspaceBindings,
        taskRevision: task.taskRevision + 1, evidenceRefs: input.evidenceRefs,
        inputRevision: input.inputRevision,
        ...structuredClone({ executionRevision: assignment.executionRevision,
          boundTaskInputRevision: assignment.boundTaskInputRevision,
          approvalRevision: assignment.approvalRevision, inputBindings: assignment.inputBindings }),
        freezeRevision: task.freezeRevision, writesStopped: input.writesStopped === true,
        processStopped: input.processStopped === true,
        freezeValid: input.writesStopped === true && input.processStopped === true });
      task.state = 'submitted';
      task.phase = 'submitted';
      task.cleanupPending = true;
    } else {
      task.lastReportAt = new Date().toISOString();
      if (operation === 'block') {
        requireValue(typeof input.blocker === 'string' && input.blocker.trim(),
          'INVALID_INPUT', 'A concrete blocker is required.');
      }
      let applicable = true;
      delete task.blockedReason;
      try {
        // A progress update must not resume work against a different read-only revision.
        if (operation === 'report') verifyAssignedReads(tx, task, assignment);
        currentExecutionEligibility(tx, task, { worker,
          grant: tx.grants.get(compositeId(task.id, worker.id)), record: assignment,
          requireGrant: true, requireActive: true });
      } catch (error) {
        if (!(error instanceof BoardError)) throw error;
        applicable = false;
        // Only emit codes and indices. Source paths and raw error text can contain private input.
        task.blockedReason = error.details?.reasonCode === 'SHARED_WRITE_NOT_FILE'
          ? { reasonCode: error.details.reasonCode, scopeIndex: error.details.scopeIndex,
            nextStep: error.details.nextStep }
          : { reasonCode: error.code,
            nextStep: 'Pause writes. Check show, source-check, workspace bindings and active grant.' };
      }
      // Progress may describe invalid input, but cannot silently resume a reconciliation hold.
      requireValue(operation === 'block' ||
        !effectivePending(tx, task.id).some(question => blocksExecution(tx, question)),
        'QUESTION_PENDING', 'A current task decision still blocks execution.');
      task.state = operation === 'block' || !applicable ?
        'blocked' : 'running';
      task.phase = input.phase ?? (task.state === 'running' && task.phase === waitingForAgentPhase ?
        'running' : task.phase);
      task.progress = input.progress ?? '';
      task.blocker = task.blockedReason?.reasonCode ?? input.blocker ?? null;
      if (input.nextCheckpoint !== undefined) {
        requireValue(typeof input.nextCheckpoint === 'string' && input.nextCheckpoint.length <= 280,
          'INVALID_INPUT', 'Next checkpoint must be a compact summary.');
        task.nextCheckpoint = input.nextCheckpoint;
      }
    }
  } else if (operation === 'request-human-step') {
    requestHumanStep(tx, task, input);
  } else if (operation === 'request-manual-acceptance') {
    requestManualAcceptance(tx, task, input);
  } else if (operation === 'accept') {
    requireValue(!task.manualAcceptance, 'CONFLICT', 'This task requires local human confirmation.');
    recordAcceptance(tx, task, input, acceptanceEvidence(tx, task, input));
  } else if (operation === 'release') {
    requireValue(input.writesStopped === true && input.processStopped === true,
      'RECOVERY_REQUIRED', 'Confirm all writers and processes stopped before release.');
    for (const assignment of tx.assignments.list({ taskId: task.id, active: true })) {
      tx.assignments.put({ ...assignment, active: false });
    }
    for (const reservation of tx.reservations.list({ taskId: task.id, active: true })) {
      tx.reservations.put({ ...reservation, active: false });
    }
    if (['running', 'blocked'].includes(task.state)) {
      task.state = task.approvalRevision > 0 ? 'open' : 'planned';
    }
    task.cleanupPending = false;
  } else {
    throw new BoardError('UNKNOWN_OPERATION', 'Unsupported operation.');
  }
  if (task.state !== 'blocked' && task.blockedReason) {
    delete task.blockedReason;
    task.blocker = null;
  }
  task.taskRevision++;
  if (['report', 'block', 'submit'].includes(operation)) recordPhase(tx, task, input.assignmentId);
  tx.tasks.put(task);
  return { task };
}

/** Project a consistent storage snapshot into bounded public lists without credentials. */
export function publicSnapshot(snapshot, {
  includeArchived = false, includeManualConfirmation = false,
} = {}) {
  const { board, ...lists } = snapshot;
  const tx = snapshotContext(snapshot);
  // The materialized browser projection is one bounded read, not one Git observation per
  // scope/candidate/dependency. Final physical revalidation still precedes returning any data.
  beginWorkspaceObservation(tx);
  try { return redact({ ...lists,
    tasks: lists.tasks.filter(task => includeArchived || task.archived !== true)
      .map(task => ({ ...task, ...readiness(tx, task, resourcesAvailable), ...dispatchView(tx, task),
        ...(includeManualConfirmation ? { manualConfirmation: manualConfirmationView(tx, task) } : {}) })),
    questions: lists.questions.map(question => projectQuestion(tx, question)),
    questionPolicy: questionPolicy(board), schemaVersion: 1, databaseSchemaVersion: board.schemaVersion,
    boardId: board.boardId, generation: board.generation,
    revision: board.boardRevision, eventSeq: board.eventSeq, replayFloor: board.replayFloor,
    sessionProfile: board.sessionProfile === undefined ? undefined : validateSessionProfile(board.sessionProfile),
    recoveryRequired: board.recoveryRequired === true,
    maintenance: board.maintenance ? { id: board.maintenance.id, active: board.maintenance.active,
      ownerId: board.maintenance.ownerId, enteredAt: board.maintenance.enteredAt } : null });
  } finally {
    try { finishWorkspaceObservation(tx); } finally { discardWorkspaceObservation(tx); }
  }
}

/** Read operations share the same dependency/resource rules as mutation-time claim checks. */
export function query(tx, operation, input) {
  resetSourceObservation(tx);
  let worker;
  if (input.actorId !== tx.board.leadId) {
    worker = tx.workers.get(input.actorId);
    requireValue(worker && worker.capabilities.some(capability => ['read', 'write'].includes(capability)),
      'UNAUTHORIZED', 'A registered reader is required.');
    authenticate(input.workerToken, worker.tokenHash);
  } else authority(tx, input, true);
  if (operation === 'orchestrate-status') {
    requireValue(!worker, 'UNAUTHORIZED', 'The Lead owns orchestration queries.');
    return redact(preview(tx, input));
  }
  if (operation === 'workspaces') return { workspaces: tx.board.workspaces.map(item => assertWorkspaceBinding(tx, item.id)) };
  if (['schedule', 'dispatch-plan', 'dispatch-status', 'replan-preview', 'workspace-preflight'].includes(operation)) {
    requireValue(!worker, 'UNAUTHORIZED', 'The Lead owns orchestration queries.');
    if (operation === 'replan-preview') return redact(replan(tx, input, mutate, false));
    if (operation === 'dispatch-status') return redact(dispatchStatus(tx, input));
    if (operation === 'dispatch-plan') return redact({ ...schedule(tx, input),
      idleCandidates: idleCandidates(tx, tx.board.dispatchAttempts ?? []) });
    if (operation === 'schedule') return redact(schedule(tx, input));
    requireValue(typeof input.workspaceId === 'string' && input.workspaceId,
      'INVALID_INPUT', 'An explicit registered workspace is required.');
    const workspace = assertWorkspaceBinding(tx, input.workspaceId);
    const { expectedHead, expectedBranch, required } = input;
    return preflightWorkspace(workspace.root, { expectedHead, expectedBranch, required });
  }
  if (operation === 'inbox') {
    requireValue(!worker, 'UNAUTHORIZED', 'The Lead owns the question inbox.');
    return redact(compactQuery(tx, operation, input, null, resourcesAvailable));
  }
  if (operation === 'show' || operation === 'source-check') {
    const task = tx.tasks.get(input.taskId);
    requireValue(task, 'NOT_FOUND', 'Task does not exist.');
    if (worker) {
      const own = tx.assignments.list({ workerId: worker.id, active: true }).map(item => item.taskId);
      requireValue(own.includes(task.id) || own.some(id => tx.dependencies.list({ taskId: id })
        .some(edge => edge.dependsOnTaskId === task.id)), 'UNAUTHORIZED', 'Task is outside current context.');
    }
    if (operation === 'source-check') {
      return { taskId: task.id, taskRevision: task.taskRevision, inputRevision: task.inputRevision,
        observation: observeSources(tx, task) };
    }
    return { task: { ...task, ...readiness(tx, task, resourcesAvailable, worker),
      ...(!worker && dispatchView(tx, task)),
      ...(!worker && task.state === 'submitted' && { repair: repairOptions(tx, task) }) },
      assignment: redact(tx.assignments.list({ taskId: task.id, active: true })[0] ?? null),
      submissions: tx.submissions.list({ taskId: task.id }).slice(-20) };
  }
  return redact(compactQuery(tx, operation, input, worker, resourcesAvailable, dispatchView));
}
