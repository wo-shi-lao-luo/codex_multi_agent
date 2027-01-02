/** Split remaining work under the existing Board lock. No Git or host mutations here. */
import { createHash } from 'node:crypto';
import { BoardError } from '../domain/errors.mjs';
import { canonical, compositeId } from '../domain/identity.mjs';
import { currentExecutionEligibility } from '../domain/execution.mjs';
import { normalizeScope, normalizeWorkspaceScope } from '../domain/workspace-scope.mjs';
import { beginWorkspaceObservation, discardWorkspaceObservation, finishWorkspaceObservation }
  from '../storage/workspaces.mjs';
import { hasPendingHumanStep } from './human-step.mjs';
import { verifyAssignedReads } from './dispatch.mjs';
import { resourcesAvailable, resourcesConflict, writersConflict } from './resources.mjs';

const text = value => typeof value === 'string' && value.trim().length > 0;
function check(condition, message, code = 'INVALID_INPUT') {
  if (!condition) throw new BoardError(code, message);
}

// Preview runs the actual mutation rules on detached records. It cannot reserve, emit or log.
function rehearsal(source) {
  const tx = { board: structuredClone(source.board), audit() {}, change() {} };
  for (const [name, repo] of Object.entries(source)) {
    if (typeof repo?.list !== 'function') continue;
    let rows;
    const all = () => rows ??= new Map(repo.list().map(row => [row.id, row]));
    tx[name] = {
      get: id => structuredClone(all().get(id)),
      list: (filter = {}) => structuredClone([...all().values()].filter(row =>
        Object.entries(filter).every(([key, value]) => row[key] === value))),
      put: row => all().set(row.id, structuredClone(row)),
      remove: id => all().delete(id),
    };
  }
  return tx;
}

function key(value) {
  const path = value.path ?? value;
  return process.platform === 'win32' ? path.toLowerCase() : path;
}
const covers = (root, path) => key(root) === key(path) || key(path).startsWith(key(root) + '/');

// Compare integration destinations even across independent checkouts. A shared checkout
// alone means serialization, not an invalid decomposition.
function checkPartition(tx, original, remaining, children, checkpoint) {
  const outputs = [remaining, ...children];
  for (const resource of original.resources ?? []) {
    const uses = outputs.flatMap(task => task.resources.filter(item => item.key === resource.key));
    check(uses.length && uses.every(item => item.mode === 'exclusive' || item.mode === resource.mode),
    'Account for every named resource without weakening its reservation.', 'SCOPE_CONFLICT');
  }
  for (const [i, task] of outputs.entries()) {
    for (const path of task.scope.write) {
      check(original.scope.write.some(root => covers(root, path)),
        'A split cannot expand the original write destinations.', 'SCOPE_CONFLICT');
      check(!outputs.slice(0, i).some(other =>
        other.scope.write.some(root => covers(root, path) || covers(path, root))),
      'One integration destination cannot have two owners.', 'SCOPE_CONFLICT');
    }
  }
  for (const path of checkpoint.protectedPaths) {
    check(text(path), 'Protected paths must be relative to the original checkout.');
    const clean = normalizeWorkspaceScope(tx, original, path, normalizeScope);
    check(remaining.scope.write.some(root =>
      (root.workspaceId ?? remaining.workspaceId) === original.workspaceId && covers(root, clean)),
    'Keep uncommitted work with the original integration checkout.', 'SCOPE_CONFLICT');
  }
}

function validateOwner(tx, input) {
  const task = tx.tasks.get(input.taskId);
  check(task?.state === 'running' && task.taskRevision === input.taskRevision && !task.verification &&
    !task.questionHold && !task.cleanupPending && !task.archived && !hasPendingHumanStep(tx.board, task),
  'Split only a current running task without unresolved holds.', 'CONFLICT');
  const active = tx.assignments.list({ taskId: task.id, active: true });
  const record = active[0];
  check(active.length === 1 && record.id === input.assignmentId && record.generation === tx.board.generation,
    'Verify the exact current assignment before splitting.', 'STALE_ASSIGNMENT');
  currentExecutionEligibility(tx, task, { record, worker: tx.workers.get(record.workerId),
    grant: tx.grants.get(compositeId(task.id, record.workerId)), requireGrant: true, requireActive: true });
  const held = tx.reservations.list({ taskId: task.id, active: true });
  const expected = tx.taskResources.list({ taskId: task.id });
  check(held.length === expected.length && held.every(row => row.assignmentId === record.id) &&
    expected.every(item => held.some(row => row.kind === item.kind && row.key === item.key &&
      row.mode === item.mode)), 'Reconcile the original reservations before splitting.', 'RECOVERY_REQUIRED');
  verifyAssignedReads(tx, task, record);
  return task;
}

function describe(tx, children) {
  return children.map((task, i) => {
    const requested = tx.taskResources.list({ taskId: task.id });
    const serializeWith = children.slice(0, i).filter(other =>
      writersConflict(tx, task, other) ||
      resourcesConflict(requested, tx.taskResources.list({ taskId: other.id })));
    return { taskId: task.id, workspaceId: task.workspaceId, scope: task.scope, resources: task.resources,
      ...(task.sharedCheckoutWrites && { sharedCheckoutWrites: true }),
      serializeWith: serializeWith.map(other => other.id),
      resourcesAvailable: resourcesAvailable(tx, task, { scheduling: true }) };
  });
}

export function replan(source, input, mutate, apply) {
  if (apply) return split(source, input, mutate, true);
  // The detached preview has a different identity from the storage read transaction.
  // Give it the same bounded Git checks, including one fresh identity pass before return.
  const tx = rehearsal(source);
  beginWorkspaceObservation(tx);
  try {
    const result = split(tx, input, mutate, false);
    finishWorkspaceObservation(tx);
    return result;
  } finally {
    discardWorkspaceObservation(tx);
  }
}

function split(tx, input, mutate, apply) {
  const task = validateOwner(tx, input);
  const { children, remaining, checkpoint, assignmentId } = input;
  check(Array.isArray(children) && children.length > 0 && children.length <= 12 &&
    children.every(child => text(child?.id) && Array.isArray(child.scope?.write)) &&
    Array.isArray(remaining?.scope?.write) && Array.isArray(remaining.scope.read) &&
    Array.isArray(remaining.resources) && Object.keys(remaining).every(k => ['scope', 'resources'].includes(k)),
  'Supply a remaining scope and resources, and one to twelve ordered task contracts.');
  check(text(checkpoint?.revision) && Array.isArray(checkpoint.evidenceRefs) &&
    checkpoint.evidenceRefs.length && checkpoint.evidenceRefs.every(text) &&
    Array.isArray(checkpoint.protectedPaths) &&
    Object.keys(checkpoint).every(k => ['revision', 'evidenceRefs', 'protectedPaths'].includes(k)),
  'Supply a reviewed checkpoint revision, evidence references and protected paths.');
  const revision = tx.board.boardRevision;
  const previewHash = createHash('sha256').update(canonical({ generation: tx.board.generation,
    revision, taskId: task.id, taskRevision: task.taskRevision, assignmentId, checkpoint, remaining, children,
  })).digest('hex');
  if (apply) {
    check(input.expectedRevision === revision && input.previewHash === previewHash,
      'Refresh the split preview before applying.', 'CONFLICT');
    check(input.contractApproved === true && text(input.reason) &&
      input.writesStopped === true && input.processStopped === true,
    'Require approved scope, a reason and confirmed stop of the original writer and processes.',
    'RECOVERY_REQUIRED');
  }
  const actor = { actorId: input.actorId, leadToken: input.leadToken };
  const prior = tx.dependencies.list({ taskId: task.id }).map(edge =>
    ({ taskId: edge.dependsOnTaskId, gate: edge.gate }));
  const before = new Map(tx.tasks.list().map(row => [row.id, row.taskRevision]));
  // Topological order is intentional. No child may bypass the old input gates.
  const parts = children.map(child => {
    check(Array.isArray(child.dependencies ?? []), 'Child dependencies must be an array.');
    const dependencies = [...prior, ...(child.dependencies ?? [])];
    const result = mutate(tx, 'sync-task', { ...actor, action: 'prepare', contractApproved: true,
      task: { ...child, dependencies } });
    // Split work remains in the original goal. A new scope never inherits the
    // parent's interruptibility or a slot just because it came from that task.
    if (task.orchestration) {
      const { goalId, wipLimit } = task.orchestration;
      check(!child.allowLeadInline && child.id !== goalId,
        'Use a separate worker for split work and reserve integration for the original owner.');
      result.task.orchestration = { goalId, wipLimit, interruptible: false,
        kind: result.task.verification ? 'verification' : 'development' };
      tx.tasks.put(result.task);
    }
    return result.task;
  });
  const reason = apply ? input.reason : 'Rehearsal';
  const amended = mutate(tx, 'amend', { ...actor, taskId: task.id, taskRevision: task.taskRevision,
    expectedInputRevision: task.inputRevision, reason, evidenceRefs: checkpoint.evidenceRefs,
    patch: { ...remaining, dependencies: [...prior, ...parts.map(child =>
      ({ taskId: child.id, gate: 'accepted-result' }))] } }).task;
  checkPartition(tx, task, amended, parts, checkpoint);
  // Release only inside the transaction, after old grants have been revoked. Preserve
  // the original task ID and acceptance policy as the downstream integration gate.
  const parent = mutate(tx, 'release', { ...actor, taskId: task.id, taskRevision: amended.taskRevision,
    writesStopped: true, processStopped: true }).task;
  parent.phase = 'planned';
  if (task.orchestration) parent.orchestration = { ...task.orchestration, kind: 'integration' };
  parent.dispatchRequired = true;
  parent.replan = { pending: true, revision: checkpoint.revision, childIds: parts.map(child => child.id),
    protectedPaths: checkpoint.protectedPaths.map(path => normalizeScope(
      tx.board.workspaces.find(workspace => workspace.id === parent.workspaceId).root, path)) };
  tx.tasks.put(parent);
  const affected = tx.tasks.list().filter(row => before.has(row.id) && row.id !== task.id &&
    before.get(row.id) !== row.taskRevision).map(row => row.id);
  const event = { taskId: task.id, taskRevision: parent.taskRevision, assignmentId,
    childIds: parts.map(child => child.id), affected, previewHash };
  tx.audit('replan-apply', { ...event, actorId: actor.actorId, checkpoint, reason });
  tx.change('replan-apply', event);
  return { ...event, revision, applied: apply, remaining: parent.scope, remainingResources: parent.resources,
    checkpointRevision: parent.replan.revision, protectedPaths: parent.replan.protectedPaths,
    children: describe(tx, parts), nextStep: 'Schedule children. After acceptance reconcile and approve integration.' };
}
