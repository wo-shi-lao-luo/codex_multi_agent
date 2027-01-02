/** Data-only catalog of implemented CLI inputs; help never opens a board or probes SQLite. */
import { BoardError } from '../domain/errors.mjs';

const mutation = ['operationId', 'actorId', 'generation'];
const task = ['taskId', 'taskRevision'];
const lead = [{ when: 'Lead actor', requiredFields: ['leadToken'] }];
const actor = [...lead, { when: 'Registered direct worker', requiredFields: ['workerToken'] }];
const writer = [{ when: 'Current registered direct writer', requiredFields: ['workerToken'] }];
const questionActor = [
  ...writer,
  { when: 'Lead proxy for the current registered worker',
    requiredFields: ['leadToken', 'reportedByWorkerId', 'taskId'] },
  { when: 'Lead recording a lead-recorded worker question or acknowledgement',
    requiredFields: ['leadToken', 'reportedByWorkerId', 'taskId', 'reportEvidenceRefs'] },
  { when: 'Registered Lead inline executor', requiredFields: ['leadToken'] },
];
const commands = [];

/** Describe actual payload fields, with conditional authority separate from unconditional fields. */
function entry(operation, requiredFields = [], optionalFields = [], conditions = [], notes = '') {
  commands.push({ operation, requiredFields, optionalFields,
    conditions: structuredClone(conditions), notes });
}
/** Expand the mutation envelope without implying that all actor credential alternatives are required. */
function write(operation, required = [], optional = [], conditions = lead) {
  entry(operation, [...mutation, ...required], optional, conditions);
}

// A prepared goal is a group of normal tasks. Only a new next receipt authorizes host action.
const planning = ['slots', 'leadAvailable'];
write('orchestrate-start', ['goalId', 'contractApproved', 'packages'],
  [...planning, 'serialReason', 'recheckAt', 'wipLimit']);
entry('orchestrate-status', ['actorId', 'goalId'], [...planning, 'expectedRevision'], lead,
  'Read-only goal preview. Lead availability is separate from up to six observed worker seats.');
write('orchestrate-next', ['goalId', 'expectedRevision', 'slots', 'evidenceRefs'],
  ['leadAvailable', 'leadClaimToken', 'workspaceChecks', 'provider']);
write('orchestrate-bind', ['goalId', 'attemptId', ...task, 'approvalRevision', 'workerId',
  'role', 'hostId', 'status', 'capacityObservation', 'capacityObservation.available',
  'capacityObservation.evidenceRefs', 'evidenceRefs'], ['worker', 'claimToken']);
write('orchestrate-result', ['goalId', 'report'], [...planning, 'release']);
entry('orchestrate-arm', ['actorId', 'generation', 'expectedRevision', 'goalId', 'turnId',
  'agentIds', 'observerConfig'], ['allowStop', 'slots'], lead,
  'Opt-in local reminder for bound active children only. Never starts or accepts work.');
entry('orchestrate-disarm', ['actorId', 'generation', 'turnId', 'observerConfig'],
  ['expectedRevision'], lead, 'Revoke a turn before pausing or ending a run.');
entry('schedule', ['actorId'], ['slots', 'taskIds', 'expectedRevision', 'limit'], lead,
  'Read-only Lead preview. Supply at most six observed free seats {role, workerId?}. '
  + 'Omitted slots mean unknown capacity. A missing workerId proposes a new native role. '
  + 'Selection respects remaining Board invitation capacity and never starts work. Reconcile after changes.');
commands.push({ ...structuredClone(commands.at(-1)), operation: 'dispatch-plan' });
commands.at(-1).notes += ' Also returns idle registered candidates. Verify host availability separately.';
entry('dispatch-status', ['actorId'], ['attemptId', 'taskId', 'before'], lead,
  'Capacity counts outstanding invitations across this Board, not lifetime attempts or running workers. '
  + 'Use pendingIds for reconciliation. Latest 100 matches and timings; use nextBefore as before '
  + 'with the same task filter for older pages. Counts cover all matches. '
  + 'Read-only Board observations. Idle candidates do not establish host capacity. '
  + 'Invite-to-claim milliseconds include coordination and host delay. Missing evidence yields null. '
  + 'Reported phases and overlap cover bounded Board checkpoints only. modelUsage is unknown.');
entry('replan-preview', ['actorId', ...task, 'assignmentId', 'remaining', 'children', 'checkpoint'],
  [], lead, 'Read-only rehearsal on the exact running assignment. Review serialization, '
  + 'affected tasks and retained paths before stopping the writer. No transfer or host action.');
write('replan-apply', [...task, 'assignmentId', 'remaining', 'children', 'checkpoint',
  'expectedRevision', 'previewHash', 'reason', 'contractApproved', 'writesStopped', 'processStopped']);
commands.at(-1).notes = 'Repeat the reviewed proposal with all three confirmations true. '
  + 'Conflict requires a fresh preview. Read back after a lost reply. Never start agents from a receipt.';
entry('workspace-preflight', ['actorId', 'workspaceId', 'expectedHead', 'expectedBranch', 'required'],
  [], lead, 'Read-only check of a registered clean checkout. Full commit, branch (null if detached), '
  + 'and up to 64 required relative {path, kind: file or directory} runtime assets.');
entry('session-path', ['hostId', 'mainSessionId', 'projectId'], [], [],
  'Pure context routing before runtime/SQLite. Names never determine keys or paths.');
entry('runtime-doctor', [], [], [],
  'Informational optional Board check without paths or project writes. available=false does not disable the Kit.');
entry('initialize', ['actorId', 'leadToken'], ['boardId', 'sessionProfile'], [
  { when: 'sessionProfile supplied', requiredFields: ['sessionProfile.hostId',
    'sessionProfile.mainSessionId', 'sessionProfile.projectId', 'sessionProfile.projectName',
    'sessionProfile.sessionName'], notes: 'Requires matching --session-key and canonical relative session path.' },
]);
write('session-sync', ['expectedLabelRevision', 'projectName', 'sessionName']);
commands.at(-1).notes = 'Lead-only label CAS on the bound board. Requires --session-key. '
  + 'Normalized unchanged names are authenticated no-op observations; no task or approval changes.';
for (const name of ['show', 'source-check', 'ready', 'status', 'inbox', 'workspaces']) {
  entry(name, ['actorId', ...(['show', 'source-check'].includes(name) ? ['taskId'] : [])],
    name === 'source-check' ? [] : name === 'show' ? ['history', 'limit', 'cursor'] : ['limit', 'cursor'],
    name === 'inbox' ? lead : actor);
  if (name === 'status') {
    commands.at(-1).notes = 'Scheduling counts use actor-visible unarchived tasks before pagination. '
      + 'Host capacity is unknown; worker dispatch counts are undisclosed. Missing lastReportAt is '
      + 'unknown, not a label-sync or page-refresh time.';
  }
}
entry('inspect', ['actorId', 'leadToken'], ['generation']);
entry('backup', ['actorId', 'leadToken', 'destination'], ['generation']);
commands.at(-1).notes = 'Existing board policy is audited. After Lead authentication, a bounded '
  + '_work/<slug>/ backup can add _work/ protection. Custom directories require existing literal policy.';
entry('restore', ['actorId', 'leadToken', 'backupPath', 'writesStopped', 'processStopped',
  'maintenanceApproved']);
commands.at(-1).notes = 'Restore output requires an existing effective literal ignore policy in Git projects.';
entry('serve', ['actorId', 'leadToken'], ['generation', 'port', 'serviceControlToken']);
for (const name of ['service-status', 'service-stop', 'service-open']) {
  entry(name, ['url', 'port', 'serviceId', 'boardId', 'generation', 'serviceControlToken'],
    ['timeoutMs', 'sessionKey', 'serviceMode', 'hubId', 'routeBase'], [],
    'Caller-held flat service identity. No database access. Stop status stopping acknowledges '
    + 'acceptance; it does not certify completed shutdown.');
}
commands.at(-1).notes = 'Returns an ephemeral one-use browser URL, valid for 120 seconds; '
  + 'at most 8 pending tickets including startup. Capacity rejects without eviction. Running means '
  + 'issuance succeeded, not host-opened proof. No database access or automatic browser launch.';
commands.at(-1).notes += ' Shared mode requires serviceMode=shared-v1, hubId and '
  + 'routeBase=/boards/<sessionKey>/. service-stop detaches only that Board.';
write('register', ['worker', 'worker.id', 'worker.role', 'worker.mode', 'worker.capabilities'],
  ['worker.hostId', 'worker.workerToken', 'worker.principal', 'worker.runtimeIdentity'], [
    ...lead, { when: 'worker.mode=direct or lead-proxy', requiredFields: ['worker.workerToken'] },
  ]);
write('bind-lead-principal', ['expectedBoardRevision', 'principal', 'principal.hostId',
  'principal.agentId', 'principal.evidenceRefs']);
commands.at(-1).notes = 'Forward-only null-to-known observed principal binding for the registered inline Lead. '
  + 'Bound session host/main-session IDs must match. Historical allocations/submissions stay unchanged. Use explicit stopped-owner transfer '
  + 'for a fresh allocation and freeze; independent checks must bind the new freeze. No host attestation is inferred.';
write('sync-task', ['action'], ['task', 'contractApproved', 'taskId', 'taskRevision',
  'approvalRevision', 'workerId', 'claimToken', 'approvedResponsibilities', 'assignmentId',
  'phase', 'progress', 'blocker', 'nextCheckpoint', 'reportEvidenceRefs']);
commands.at(-1).conditions.push(
  { when: 'action=prepare', requiredFields: ['task', 'contractApproved:true'] },
  { when: 'action=assign', requiredFields: ['taskId', 'taskRevision', 'approvalRevision', 'workerId', 'claimToken'] },
  { when: 'action=report', requiredFields: ['taskId', 'taskRevision', 'workerId', 'assignmentId', 'claimToken'] },
);
commands.at(-1).notes = 'One atomic operation/receipt: prepare adds and approves the explicit contract. '
  + 'Delegated claims require schedule, dispatch-next and confirmed record-dispatch first. '
  + 'assign grants then allocates an existing observed worker; report records a milestone through the '
  + 'registered inline/proxy/recorded mode. Direct workers report themselves. No spawn, auto-accept, '
  + 'implicit submit, reset or scope expansion. Retain the exact operationId and request on uncertain retry; '
  + 'read current state after conflict or revoked replay. Activation does not update later milestones.';
write('add', ['task', 'task.id', 'task.title', 'task.outcome', 'task.sourceRefs',
  'task.acceptanceRefs', 'task.eligibleRoles'], ['task.priority', 'task.estimateMinutes', 'task.sharedCheckoutWrites',
  'task.acceptancePolicy.developerChecks', 'task.scope.read',
  'task.scope.write', 'task.resources', 'task.dependencies', 'task.requiredSkills',
  'task.responsibilities', 'task.allowLeadInline', 'task.workspaceId', 'task.acceptancePolicy',
  'task.verification']);
commands.at(-1).notes = 'Compatibility operation. Use sync-task prepare for new delegated packages. '
  + 'On an adopted Board, raw add retains the same managed dispatch requirement. '
  + 'Use accepted-result for production dependencies. Only tester/reviewer '
  + 'roles without Lead-inline may consume frozen-submission. Independent checks require exactly '
  + 'one frozen subject matching verification and eligible roles matching its kind. '
  + 'Cross-checkout reads require dispatch-next, including after a change of owner.';
write('grant', ['taskId', 'workerId', 'approvalRevision'],
  ['executionMode', 'approvedResponsibilities']);
write('workspace-retire', ['workspaceId', 'expectedRevision', 'expectedHead', 'expectedBranch',
  'writesStopped', 'processStopped', 'evidenceRefs']);
commands.at(-1).notes = 'Remove only a verified, idle secondary registration. Never deletes a '
  + 'directory or branch. Old task evidence stays historical and cannot authorize further work.';
entry('task-output', ['actorId', 'generation', ...task, 'assignmentId', 'claimToken'], [], actor,
  'Provision assignment-local logs, screenshots, artifacts and runtime under the Board project.');
entry('workspace-manage', ['actorId', 'generation', 'expectedRevision', 'action', 'approved'],
  ['hostSupported', 'fallbackMode', 'baseCommit', 'writers', 'id', 'targetCommit', 'targetBranch',
    'allowMerge', 'commit', ...task, 'writesStopped', 'processStopped'], lead,
  'plan/prepare: hostSupported, baseCommit, writers[{id,writePaths,requiredInputs?,resources?}]. '
  + 'integrate: registered id, frozen taskId/taskRevision, commit, targetBranch, targetCommit. '
  + 'cleanup: retired id, commit, targetBranch. Both require confirmed stops. Inspect reasonCode.');
write('resume-repair', [...task, 'expectedInputRevision', 'expectedApprovalRevision', 'workerId',
  'hostId', 'role', 'claimToken', 'reason', 'evidenceRefs'], ['expectedRevision', 'attemptId',
  'capacityObservation', 'capacityObservation.available', 'capacityObservation.evidenceRefs', 'workspaceChecks']);
write('workspace-register', ['workspace', 'workspace.id', 'workspace.root']);
write('lead-inline-assign', [...task, 'approvalRevision', 'claimToken']);
write('lead-inline-report', [...task, 'assignmentId', 'claimToken', 'action'],
  ['phase', 'progress', 'blocker', 'nextCheckpoint', 'evidenceRefs', 'inputRevision',
    'selfTests', 'writesStopped', 'processStopped']);
write('lead-record-report', [...task, 'reportedByWorkerId', 'assignmentId', 'claimToken',
  'action', 'reportEvidenceRefs'], ['phase', 'progress', 'blocker', 'nextCheckpoint',
    'evidenceRefs', 'inputRevision', 'selfTests', 'writesStopped', 'processStopped']);
write('approve', task);
write('claim', [...task, 'claimToken'], [],
  [{ when: 'Authorized direct worker', requiredFields: ['workerToken'] }]);
write('assign', [...task, 'workerId', 'claimToken']);
for (const name of ['report', 'block', 'submit']) {
  const payload = name === 'submit' ? ['evidenceRefs', 'inputRevision'] :
    name === 'block' ? ['blocker'] : [];
  write(name, [...task, 'assignmentId', 'claimToken', ...payload],
    name === 'submit' ? ['selfTests', 'writesStopped', 'processStopped'] :
      ['phase', 'progress', 'blocker', 'nextCheckpoint'], writer);
  commands.at(-1).notes = 'Direct worker only. The Lead reports through lead-proxy-report. '
    + 'Report/block records server-owned lastReportAt; submit does not. Caller timestamps are rejected.';
}
write('lead-proxy-report', [...task, 'reportedByWorkerId', 'assignmentId', 'claimToken', 'action'],
  ['phase', 'progress', 'blocker', 'nextCheckpoint', 'evidenceRefs', 'inputRevision',
    'selfTests', 'writesStopped', 'processStopped']);
commands.at(-1).conditions.push(
  { when: 'action=submit', requiredFields: ['evidenceRefs', 'inputRevision'] },
  { when: 'action=block', requiredFields: ['blocker'] },
);
commands.at(-1).notes = 'Only action=report/block records server-owned lastReportAt; submit does not. '
  + 'Caller lastReportAt is rejected. Exact receipt replay preserves the recorded time.';
write('accept', [...task, 'gatesSatisfied', 'evidenceRefs'], ['checkResults']);
write('request-human-step', [...task, 'kind', 'assignee', 'instruction', 'expected'],
  ['guide', 'resultPrompt', 'writesStopped', 'processStopped']);
commands.at(-1).conditions.push({ when: 'kind=verification', requiredFields: ['guide', 'resultPrompt'] });
commands.at(-1).notes = 'Lead parks a session task for one human verification, test, or operation. '
  + 'Active work or ownership requires stopped-write and stopped-process evidence. '
  + 'For verification, instruction identifies the subject, expected defines overall success, '
  + 'guide lists the steps, and resultPrompt explains what to record. '
  + 'The human result returns to the Agent queue without accepting the task.';
write('request-manual-acceptance', [...task, 'evidenceRefs'], ['checkResults', 'guide']);
commands.at(-1).notes = 'Lead attests the non-human gates for one current frozen submission. '
  + 'The local dashboard can then confirm it. A changed result needs new preparation.';
write('release', [...task, 'writesStopped', 'processStopped']);
write('amend', [...task, 'reason', 'expectedInputRevision', 'patch']);
for (const name of ['return', 'reopen']) write(name, [...task, 'reason']);
write('cancel', [...task, 'reason'], ['handoffRefs']);
commands.at(-1).conditions.push({ when: 'Integration still protects checkpoint paths',
  requiredFields: ['handoffRefs'] });
write('transfer', [...task, 'reason', 'newWorkerId', 'newClaimToken', 'expectedApprovalRevision',
  'writesStopped', 'processStopped', 'handoffRefs']);
write('reconcile', [...task, 'reason', 'expectedInputRevision', 'decision'], ['patch', 'evidenceRefs'], [
  ...lead,
  { when: 'All sourceRefs are legacy opaque declarations', requiredFields: ['sourceObservation',
    'sourceObservation.available', 'sourceObservation.revision', 'sourceObservation.evidenceRefs'] },
]);
commands.at(-1).conditions.push({ when: 'decision=amend', requiredFields: ['patch'] });
commands.at(-1).notes = 'Typed references use actual bounded file observations and approval pins; '
  + 'changed or inaccessible sources commit blocked invalidation. Legacy sourceObservation remains '
  + 'an explicit Lead declaration, not filesystem proof.';
write('recover', ['expectedBoardRevision', 'externalEffectsReviewed', 'decisions']);
write('dispatch-next', ['attemptId', 'expectedRevision', 'taskId', 'role', 'slot', 'slots',
  'evidenceRefs'], ['taskIds', 'workspaceChecks']);
commands.at(-1).notes = 'Lead-only, single-use intent from schedule. A lost reply requires inspecting '
  + 'pending attempts. Supply workspaceChecks (workspace-preflight fields) for each execution, '
  + 'read, typed source or write root in requiredWorkspaces. Rechecked at claim. Resolve via '
  + 'record-dispatch, then use normal authorization and assignment.';
write('record-dispatch', ['attemptId', 'role', 'status', 'capacityObservation',
  'capacityObservation.available', 'capacityObservation.evidenceRefs', 'evidenceRefs'],
['taskId', 'hostId', 'workerId', 'writesStopped', 'processStopped']);
commands.at(-1).conditions.push({ when: 'status=known', requiredFields: ['hostId', 'workerId'] });
write('recheck-start', [...task, 'previousTaskId', 'subjectFreezeRevision', 'role', 'hostId',
  'workerId', 'attemptId', 'expectedRevision', 'approvalRevision', 'evidenceRefs',
  'capacityObservation', 'capacityObservation.available', 'capacityObservation.evidenceRefs',
  'claimToken'], ['workspaceChecks', 'approvedResponsibilities']);
commands.at(-1).notes = 'One observed available lead-proxy checker, same frozen subject and kind, '
  + 'new approved verification task. Record intent and bind together. Never launch a worker here.';
write('recheck-finish', [...task, 'subjectFreezeRevision', 'role', 'hostId', 'workerId', 'assignmentId',
  'claimToken', 'evidenceRefs', 'inputRevision', 'writesStopped', 'processStopped']);
commands.at(-1).notes = 'Submit fresh independent evidence and release stopped read-only work atomically. '
  + 'Does not accept it. On uncertain replies read show and dispatch-status.';
write('dispatch-bind', ['attemptId', ...task, 'approvalRevision', 'role', 'status', 'hostId',
  'workerId', 'capacityObservation', 'capacityObservation.available', 'capacityObservation.evidenceRefs',
  'evidenceRefs'], ['worker', 'claimToken', 'approvedResponsibilities', 'executionMode']);
commands.at(-1).conditions.push({ when: 'lead-recorded or lead-proxy', requiredFields: ['claimToken'] });
commands.at(-1).notes = 'Bind one observed planned/unknown invitation. Supply worker only for new registration. '
  + 'Direct workers must claim separately. Reconcile lost replies by attemptId before retrying.';
write('ask', [...task, 'assignmentId', 'claimToken', 'step', 'question', 'checkedRefs', 'impact'],
  ['options', 'recommendation', 'blocking', 'reportEvidenceRefs'], questionActor);
commands.at(-1).notes = 'Lead proxy identifies the actual registered reporter. Read-only proxy '
  + 'workers require read capability and an empty write scope; direct reports require a direct writer. '
  + 'Lead-recorded questions require reportEvidenceRefs; inline questions use the registered Lead.';
write('answer', ['questionId', 'questionRevision', 'answerRevision', 'answer', 'answer.text',
  'answer.decision', 'answer.evidenceRefs'], [], [
    ...lead,
    { when: 'Replacing a needs-approval or scope-change answer with clarify',
      requiredFields: ['answer.authorizationEvidenceRefs'] },
  ]);
commands.at(-1).notes = 'Authorization evidence does not replace current approval/grant or a '
  + 'required scope amendment when resolving an approval hold.';
write('ack-answer', ['questionId', 'questionRevision', 'answerRevision', 'assignmentId',
  'claimToken', 'applied', 'evidenceRefs'], ['taskId', 'reportEvidenceRefs'], questionActor);
commands.at(-1).notes = 'Lead proxy requires taskId and the actual registered reportedByWorkerId. '
  + 'Read-only proxy workers require read capability and an empty write scope. '
  + 'Lead-recorded acknowledgements require reportEvidenceRefs.';
write('ack-inbox', ['notificationBatchId']);
entry('maintenance-status');
entry('diagnose', [], ['level']);
for (const name of ['enter-maintenance', 'exit-maintenance', 'migrate']) {
  entry(name, [...mutation, 'leadToken', 'expectedBoardRevision', 'maintenanceId',
    'maintenanceToken', 'quiescence', ...(name === 'migrate' ?
      ['fromVersion', 'toVersion', 'backupPath'] : [])]);
  commands.at(-1).requiredFields.push('quiescence.writersStopped', 'quiescence.servicesStopped',
    'quiescence.evidenceRefs');
  commands.at(-1).notes = 'Board and migration backup output policy is audit-only and must already '
    + 'be effective. Missing policy fails with ARTIFACTS before database writes.';
  if (name === 'migrate') commands.at(-1).notes +=
    ' Explicit version pairs are 2 to 3 and 3 to 4; other steps are unsupported.';
}

const lifecycleCredentials = ['actorId', 'leadToken', 'generation'];
const lifecycleMutation = [...lifecycleCredentials, 'operationId', 'expectedBoardRevision'];
const classification = ['classificationRefs'];
entry('preview-archive', [...lifecycleCredentials, 'taskIds', 'action'], classification);
entry('archive', [...lifecycleMutation, 'taskIds', 'action', 'previewHash', 'approvalRef'], classification);
for (const command of commands.filter(item => ['preview-archive', 'archive'].includes(item.operation))) {
  command.conditions.push({ when: 'Providing classificationRefs entries', requiredFields: [
    'classificationRefs[].taskId', 'classificationRefs[].decision', 'classificationRefs[].evidenceRefs',
    'classificationRefs[].observedBoardRevision',
  ] });
}
for (const name of ['preview-prune', 'apply-prune']) {
  entry(name, [...(name === 'preview-prune' ? lifecycleCredentials : lifecycleMutation), 'target',
    'retentionApprovalRef', ...(name === 'apply-prune' ? ['previewHash', 'approvalRef'] : [])],
  ['taskIds', 'throughEventSeq'], [
    { when: 'target=change-events', requiredFields: ['throughEventSeq'] },
    { when: 'target=tasks', requiredFields: ['taskIds'] },
  ]);
  commands.at(-1).notes = 'Only approved change-events transport prefixes can be pruned. '
    + 'Task deletion is unsupported and returns protected diagnostics.';
}
entry('checkpoint', [...lifecycleMutation, 'mode']);
for (const name of ['compress-backup', 'decompress-backup']) {
  entry(name, [...lifecycleMutation, 'sourcePath', 'destination', 'expectedSha256',
    'maxUncompressedBytes', ...(name === 'decompress-backup' ? ['expectedDatabaseSha256'] : [])]);
}
entry('restore-migration-backup-2-to-3', [...lifecycleMutation, 'backupPath', 'expectedSha256']);
entry('restore-migration-backup-3-to-4', [...lifecycleMutation, 'backupPath', 'expectedSha256']);
for (const name of ['preview-vacuum', 'vacuum']) {
  entry(name, [...lifecycleMutation, 'maintenanceId', 'maintenanceToken', 'quiescence',
    'quiescence.writersStopped', 'quiescence.servicesStopped', 'quiescence.evidenceRefs',
    'policyVersion', 'backupPath', 'expectedBackupSha256', 'windowApprovalRef',
    ...(name === 'vacuum' ? ['previewHash'] : [])]);
}
entry('resolve-maintenance-operation', [...lifecycleMutation, 'maintenanceId', 'maintenanceToken',
  'pendingOperationId', 'decision', 'processObservation', 'processObservation.pid',
  'processObservation.instanceId', 'processObservation.stopped', 'processObservation.evidenceRefs',
  'integrityEvidenceRefs']);
commands.at(-1).notes = 'decision=abandon-unknown requires matching stopped-owner and integrity '
  + 'evidence; resolution does not claim that the physical operation completed.';

// Additive, machine-readable shapes for the easily confused execution fields.
const string = { type: 'string', minLength: 1 };
const integer = { type: 'integer', minimum: 1 };
commands.find(c => c.operation === 'orchestrate-start').notes =
  'Approve ordered {task,kind,interruptible?} packages. A first single package needs serialReason and recheckAt. '
  + 'Use development, integration, verification, repair or design. WIP limit 1–7 applies to development.';
commands.find(c => c.operation === 'orchestrate-next').notes =
  'Supply a fresh revision; include leadClaimToken when Lead is selected. workspaceChecks keyed by task ID. '
  + 'Only native provider. Launch returned actions once, bind real identities before handing off writes.';
commands.find(c => c.operation === 'orchestrate-result').notes =
  'report includes workerId and the normal report/block/submit fields. Release only a stopped submission. '
  + 'Outer Lead credential required. No implicit acceptance.';
for (const command of commands) {
  const fields = [...command.requiredFields, ...command.optionalFields];
  command.fieldTypes = {};
  if (fields.includes('capacityObservation.available')) {
    const bind = ['dispatch-bind', 'orchestrate-bind', 'recheck-start', 'resume-repair'].includes(command.operation);
    command.fieldTypes.status = bind ? { const: 'known' } : { enum: ['planned', 'known', 'unknown', 'failed'] };
    command.fieldTypes['capacityObservation.available'] = {
      type: ['boolean', 'null'], ...(bind && { const: true }),
      description: 'Observed availability, never a slot count. Use null for unknown. known requires true.',
    };
    command.fieldTypes['capacityObservation.evidenceRefs'] = { type: 'array', minItems: 1, items: string };
    command.exampleFragment = { status: 'known', capacityObservation: {
      available: true, evidenceRefs: ['observed host assignment'] } };
  }
  if (['recheck-start', 'resume-repair'].includes(command.operation)) {
    delete command.fieldTypes.status;
    delete command.exampleFragment.status;
  }
  if (fields.includes('subjectFreezeRevision')) command.fieldTypes.subjectFreezeRevision = integer;
  if (['sync-task', 'add'].includes(command.operation)) {
    command.fieldTypes['task.sharedCheckoutWrites'] = { type: 'boolean', default: false };
    command.fieldTypes['task.estimateMinutes'] = { type: 'object',
      required: ['implementation', 'selfTest', 'integration', 'independentTest'],
      description: 'Nonnegative integer minutes. Optional design, handoff, rework and resourceWait.' };
    command.fieldTypes['task.acceptancePolicy.developerChecks'] = { type: 'array',
      items: { enum: ['backend', 'frontend', 'logic', 'ai', 'integration'] }, uniqueItems: true };
  }
  if (fields.includes('selfTests')) command.fieldTypes.selfTests = {
    type: 'array', items: { type: 'object', required: ['boundary', 'inputRevision', 'outcome', 'evidenceRef'] },
    description: 'Pass every declared developer check on this immutable revision. Link submitted evidence.' };
  if (fields.includes('previewHash') && command.operation === 'replan-apply') {
    for (const key of ['contractApproved', 'writesStopped', 'processStopped']) {
      command.fieldTypes[key] = { const: true };
    }
    command.fieldTypes.previewHash = { type: 'string', pattern: '^[a-f0-9]{64}$' };
  }
  if (fields.includes('children')) {
    command.fieldTypes.children = { type: 'array', minItems: 1, maxItems: 12,
      description: 'New task contracts in dependency order. Existing prerequisites are inherited.' };
    command.fieldTypes.remaining = { type: 'object', required: ['scope', 'resources'] };
    command.fieldTypes.checkpoint = { type: 'object', required: ['revision', 'evidenceRefs', 'protectedPaths'],
      properties: { revision: string, evidenceRefs: { type: 'array', minItems: 1, items: string },
        protectedPaths: { type: 'array', items: string } } };
  }
  for (const name of fields.filter(name => ['taskRevision', 'approvalRevision', 'expectedInputRevision',
    'expectedBoardRevision'].includes(name))) command.fieldTypes[name] = integer;
  if (fields.includes('slots')) command.fieldTypes.slots = {
    type: 'array', maxItems: 6, items: { type: 'object', required: ['role'],
      properties: { role: string, workerId: string }, additionalProperties: false },
  };
  if (fields.includes('slot')) command.fieldTypes.slot = { type: 'integer', minimum: 0, maximum: 5 };
  if (fields.includes('expectedRevision')) command.fieldTypes.expectedRevision = { type: 'integer', minimum: 0 };
  const assets = { type: 'array', maxItems: 64, items: { type: 'object',
    properties: { path: string, kind: { enum: ['file', 'directory'] } },
    required: ['path', 'kind'], additionalProperties: false } };
  const checkout = { expectedHead: string, expectedBranch: { type: ['string', 'null'] } };
  if (command.operation === 'workspace-preflight') Object.assign(command.fieldTypes, checkout, { required: assets });
  if (command.operation === 'workspace-retire') Object.assign(command.fieldTypes, checkout);
  if (fields.includes('workspaceChecks')) command.fieldTypes.workspaceChecks = {
    type: 'array', maxItems: 6, items: { type: 'object',
      properties: { workspaceId: string, ...checkout, required: assets },
      required: ['workspaceId', 'expectedHead', 'expectedBranch', 'required'], additionalProperties: false },
  };
  if (fields.includes('inputRevision')) command.fieldTypes.inputRevision = {
    ...string, description: 'Immutable caller evidence fingerprint (for example a source digest). '
      + 'Different from the numeric task.inputRevision; never coerce that counter into a fingerprint.' };
  if (fields.includes('task')) {
    command.fieldTypes['task.inputRevision'] = { ...integer, readOnly: true,
      description: 'Server-owned contract counter returned by show; not an add input field.' };
    command.fieldTypes['task.dependencies'] = { type: 'array', items: { type: 'object',
      properties: { taskId: string, gate: { enum: ['accepted-result', 'frozen-submission'] } },
      required: ['taskId', 'gate'], additionalProperties: false } };
  }
  if (fields.includes('checkResults')) command.fieldTypes.checkResults = { type: 'array', items: {
    type: 'object', properties: { checkId: string, taskId: string, submissionId: string },
    required: ['checkId', 'taskId', 'submissionId'], additionalProperties: false } };
  if (fields.includes('guide')) command.fieldTypes.guide = {
    type: 'object',
    properties: {
      setup: { ...string, maxLength: 500 },
      steps: { type: 'array', minItems: 1, maxItems: 8, items: {
        type: 'object', properties: {
          action: { ...string, maxLength: 300 }, expected: { ...string, maxLength: 300 },
        },
        required: ['action', 'expected'], additionalProperties: false,
      } },
    },
    required: ['steps'], additionalProperties: false,
    description: 'The user-facing setup, actions and pass conditions shown with the pending card.',
  };
  if (fields.includes('resultPrompt')) command.fieldTypes.resultPrompt = { ...string, maxLength: 500 };
  if (command.operation === 'lead-inline-assign') command.preconditions = [
    'Register the actual Lead in lead-inline mode.', 'Explicitly approve the current task contract.',
    'Grant the actual Lead this approvalRevision before assigning; approval alone is not a grant.' ];
}

/** Return a selected or complete catalog; unknown command names fail without runtime access. */
export function help(args) {
  if (args.length && (args.length !== 2 || args[0] !== '--operation')) {
    throw new BoardError('INVALID_INPUT', 'Help accepts only --operation <implemented-command>.');
  }
  const selected = args.length ? commands.filter(item => item.operation === args[1]) : commands;
  if (!selected.length) throw new BoardError('INVALID_INPUT', 'Unknown help operation.');
  return { schemaVersion: 1, operation: 'help', ok: true, result: {
    transport: { requiredFlags: ['--project-root', '--board-path'],
      optionalFlags: ['--input', '--stdin', '--session-key'], maxInputBytes: 262144,
      notes: 'Paths required except help, runtime-doctor, session-path and service controls. Bound boards require '
        + '--session-key; legacy explicit boards reject supplied keys. Control input/flag keys must agree.' },
    commands: selected,
  } };
}
