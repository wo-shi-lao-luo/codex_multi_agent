/** Validate public request structure without echoing values or touching project state. */
import { validateDelivery } from '../domain/delivery.mjs';
import { executorIdentity } from '../domain/executor.mjs';
import { foreignReadRoots } from '../domain/workspace-scope.mjs';

/** Reject explicit contracts the legacy Lead-only flow cannot honor, before any writes. */
export function invalidLeadActivationTask(task) {
  if (!task || typeof task !== 'object') return;
  const invalidFields = [];
  const roles = task.eligibleRoles;
  if (Object.hasOwn(task, 'eligibleRoles')
      && (!Array.isArray(roles) || roles.length !== 1 || roles[0] !== 'lead')) {
    invalidFields.push('task.eligibleRoles');
  }
  if (Object.hasOwn(task, 'allowLeadInline') && task.allowLeadInline !== true) {
    invalidFields.push('task.allowLeadInline');
  }
  // Resume can reuse the initial report without going through claim. Check eligibility
  // before any journal write, including preparation for a retained Board.
  if (Array.isArray(task.dependencies) && task.dependencies.some(d => d?.gate === 'frozen-submission')) {
    invalidFields.push('task.dependencies');
  }
  if (task.verification != null) invalidFields.push('task.verification');
  if (foreignReadRoots({ ...task, sourceRefs: [] }).length) invalidFields.push('task.scope.read');
  if (foreignReadRoots({ ...task, scope: {} }).length) invalidFields.push('task.sourceRefs');
  if (invalidFields.length) {
    return {
      state: 'activation-pending',
      taskExecution: 'not-resumed',
      reasonCode: 'LEAD_INLINE_TASK_REQUIRED',
      invalidFields,
      nextStep: 'Legacy activation accepts only Lead-inline tasks. For delegated work, use sync-task prepare '
        + '(sync-task with action "prepare") with the approved task contract.',
    };
  }
}
export function requestIssues(request, { prepare = false } = {}) {
  const missingFields = [];
  const invalidFields = [];
  const object = value => value && typeof value === 'object' && !Array.isArray(value);
  const text = (value, name) => {
    if (value === undefined || value === null || value === '') missingFields.push(name);
    else if (typeof value !== 'string' || !value.trim()) invalidFields.push(name);
  };
  if (!object(request)) return { missingFields, invalidFields: ['request'] };
  const actions = ['activate', 'resume', 'recover-service', 'reopen-service', 'migrate-service', 'record-open-result', 'prepare-request'];
  if (!actions.includes(request.action)) {
    invalidFields.push('action');
  }
  text(request.actorId, 'actorId');
  if (request.action === 'reopen-service') {
    const p=request.servicePresentation;
    if (!object(p) || typeof p.expectedServiceId!=='string' || !/^[\x21-\x7e]{1,256}$/.test(p.expectedServiceId)
        || !Array.isArray(p.evidenceRefs) || !p.evidenceRefs.length || p.evidenceRefs.length>16
        || p.evidenceRefs.some(x=>typeof x!=='string'||!x.trim()||x.length>1024||/[\x00-\x1f]/.test(x))) invalidFields.push('servicePresentation');
  }
  if (request.action === 'migrate-service') {
    const migration = request.serviceMigration;
    if (!object(migration) || typeof migration.expectedServiceId !== 'string'
        || !/^[\x21-\x7e]{1,256}$/.test(migration.expectedServiceId)
        || !Array.isArray(migration.evidenceRefs) || !migration.evidenceRefs.length
        || migration.evidenceRefs.length > 16 || migration.evidenceRefs.some(ref =>
          typeof ref !== 'string' || !ref.trim() || ref.length > 1024 || /[\x00-\x1f]/.test(ref))) {
      invalidFields.push('serviceMigration');
    }
  }
  if (request.action === 'recover-service') {
    const recovery = request.serviceRecovery;
    if (!object(recovery) || recovery.confirmedStopped !== true
        || typeof recovery.expectedServiceId !== 'string'
        || !/^[\x21-\x7e]{1,256}$/.test(recovery.expectedServiceId)
        || !Array.isArray(recovery.evidenceRefs) || !recovery.evidenceRefs.length
        || recovery.evidenceRefs.length > 16
        || recovery.evidenceRefs.some(ref => typeof ref !== 'string'
          || !ref.trim() || ref.length > 1024 || /[\x00-\x1f]/.test(ref))) {
      invalidFields.push('serviceRecovery');
    }
  }
  for (const key of ['hostId', 'mainSessionId', 'projectId', 'projectName', 'sessionName']) {
    text(request.sessionProfile?.[key], `sessionProfile.${key}`);
  }
  if (request.sessionProfile !== undefined && !object(request.sessionProfile)) {
    invalidFields.push('sessionProfile');
  }
  if (request.leadPrincipal !== undefined) {
    try {
      const { principal } = executorIdentity({ principal: request.leadPrincipal });
      if (!principal || principal.hostId !== request.sessionProfile?.hostId
          || principal.agentId !== request.sessionProfile?.mainSessionId) throw new Error('Mismatch');
    } catch { invalidFields.push('leadPrincipal'); }
  }
  const credentials = ['record-open-result', 'recover-service', 'reopen-service', 'migrate-service'].includes(request.action)
    ? ['leadToken', 'serviceControlToken'] : ['leadToken', 'claimToken', 'serviceControlToken'];
  if (!prepare) for (const key of credentials) {
    text(request[key], key);
    if (typeof request[key] === 'string' && request[key]
        && (!/^[a-fA-F0-9]{64,}$/.test(request[key])
          || key === 'serviceControlToken' && request[key].length > 256)) invalidFields.push(key);
  }
  if (!['record-open-result', 'recover-service', 'reopen-service', 'migrate-service'].includes(request.action)) {
    if (request.executionApproved !== true) invalidFields.push('executionApproved');
    for (const key of ['id', 'title', 'outcome']) text(request.task?.[key], `task.${key}`);
    for (const key of ['sourceRefs', 'acceptanceRefs']) {
      if (!Array.isArray(request.task?.[key]) || !request.task[key].length) {
        invalidFields.push(`task.${key}`);
      }
    }
    // Legacy aliases otherwise disappear into the default empty scope. Never
    // reinterpret caller ownership silently, including during private preparation.
    for (const key of ['readScope', 'writeScope']) {
      if (object(request.task) && Object.hasOwn(request.task, key)) {
        invalidFields.push(`task.${key}`);
      }
      if (Object.hasOwn(request, key)) invalidFields.push(key);
    }
    if (object(request.task) && ['sharedCheckoutWrites', 'estimateMinutes', 'acceptancePolicy']
      .some(key => Object.hasOwn(request.task, key))) {
      try {
        const task = request.task;
        validateDelivery({ ...task, workspaceId: task.workspaceId ?? 'main',
          eligibleRoles: task.eligibleRoles ?? ['lead'],
          scope: { read: task.scope?.read ?? [], write: task.scope?.write ?? [] } });
      } catch { invalidFields.push('task.delivery'); }
    }
    if (request.task?.scope !== undefined) {
      if (!object(request.task.scope)) invalidFields.push('task.scope');
      else for (const key of ['read', 'write']) {
        if (request.task.scope[key] !== undefined && !Array.isArray(request.task.scope[key])) {
          invalidFields.push(`task.scope.${key}`);
        }
      }
    }
  }
  return { missingFields, invalidFields };
}

export function invalidRequest(issues) {
  return { state: 'activation-pending', reasonCode: 'REQUEST_INVALID', ...issues,
    nextStep: 'Obtain current native host/project/main-session metadata and correct the listed fields. '
      + 'Use task.scope.read/write arrays, not readScope/writeScope aliases. '
      + 'For a new Board with no retained state, call prepare-request to create private random credentials, '
      + 'then activate using -RequestPath. For existing state, recover the retained private handoff instead; '
      + 'never rotate credentials, invent IDs or treat process exit 0 as enabled.' };
}
