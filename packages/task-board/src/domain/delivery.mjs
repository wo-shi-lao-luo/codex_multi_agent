/** Optional extensions to existing contracts. Unmodified historical tasks remain readable. */
import { lstatSync } from 'node:fs';
import path from 'node:path';
import { foreignReadRoots } from './workspace-scope.mjs';
import { BoardError } from './errors.mjs';

const boundaries = new Set(['backend', 'frontend', 'logic', 'ai', 'integration']);
const phases = ['implementation', 'selfTest', 'integration', 'independentTest'];
const optional = ['design', 'handoff', 'rework', 'resourceWait'];
const invalid = reason => { throw new BoardError('INVALID_INPUT', reason); };

export function estimatedMinutes(estimate) {
  if (estimate === undefined) return null;
  const keys = [...phases, ...optional];
  if (!estimate || !phases.every(key => Object.hasOwn(estimate, key)) ||
      !Object.entries(estimate).every(([key, value]) => keys.includes(key) &&
        Number.isSafeInteger(value) && value >= 0 && value <= 1_000_000)) {
    invalid('Supply complete nonnegative integer minutes or omit the estimate.');
  }
  return Object.values(estimate).reduce((sum, value) => sum + value, 0);
}

// Set defaults only when creating or materially amending a role-specific writer contract.
// Historical approvals, inline mixed work and read-only checks are never reinterpreted.
export function setDeveloperDefaults(task) {
  if (!task.scope.write.length || !Array.isArray(task.eligibleRoles) ||
      task.acceptancePolicy?.developerChecks !== undefined ||
      !Array.isArray(task.acceptancePolicy?.requiredChecks)) return;
  const defaults = new Map([['team-backend-engineer', 'backend'], ['team-frontend-engineer', 'frontend'],
    ['team-ai-engineer', 'ai'], ['team-database-specialist', 'logic']]);
  const checks = new Set(task.eligibleRoles.map(role => defaults.get(role)).filter(Boolean));
  if (checks.size) task.acceptancePolicy = { ...task.acceptancePolicy, developerChecks: [...checks] };
}

export function validateDelivery(task, root) {
  estimatedMinutes(task.estimateMinutes);
  if (task.sharedCheckoutWrites !== undefined && typeof task.sharedCheckoutWrites !== 'boolean') {
    invalid('Shared checkout consent must be boolean.');
  }
  if (task.sharedCheckoutWrites && (task.workspaceId !== 'main' || !task.scope.write.length ||
    foreignReadRoots(task).length ||
    [...task.scope.write, ...task.scope.read].some(item =>
      (item.workspaceId ?? 'main') !== 'main' ||
      /(^|\/)\.git(\/|$)|^_work\/task-board(\/|$)/i.test(item.path ?? item)))) {
    invalid('Shared writes require bounded main checkout files outside Git and Board state.');
  }
  for (const item of task.scope.write) {
    if (/^_work(?:$|\/(?:team|team-workspaces|task-board)(?:\/|$))/i.test(item.path ?? item)) {
      invalid('Managed outputs and checkout roots cannot be source grants.');
    }
  }
  if (task.sharedCheckoutWrites) {
    for (const [scopeIndex, item] of task.scope.write.entries()) {
      const file = item.path ?? item;
      // Existing directories and ancestors of reserved state cannot be file-level grants.
      if (/^_work$|\/$/i.test(file)) invalid('Declare individual files outside Board state.');
      const entry = root && lstatSync(path.join(root, file), { throwIfNoEntry: false });
      if (entry && !entry.isFile()) {
        throw new BoardError('INVALID_INPUT', 'Shared writers may reserve files only.', {
          reasonCode: 'SHARED_WRITE_NOT_FILE', scopeIndex,
          nextStep: 'Use task-output for disposable artifacts. Stop and release before amending source scope.',
        });
      }
    }
  }
  const checks = task.acceptancePolicy?.developerChecks;
  if (task.scope.write.length && task.eligibleRoles.includes('team-fullstack-engineer') &&
      (!Array.isArray(checks) || !checks.includes('backend') || !checks.includes('frontend'))) {
    invalid('Full-stack implementation requires both backend and frontend developer checks.');
  }
  if (checks !== undefined && (!Array.isArray(checks) || !checks.length ||
    checks.some(key => !boundaries.has(key)) || new Set(checks).size !== checks.length)) {
    invalid('Declare distinct supported developer checks.');
  }
}

/** Verify receipt completeness and version binding. Evidence quality still needs human or agent inspection. */
export function developerReceipt(task, input) {
  const required = task.acceptancePolicy?.developerChecks;
  if (!required && input.selfTests === undefined) return {};
  const rows = input.selfTests;
  if (!required || !Array.isArray(rows) || rows.length !== required.length ||
      !Array.isArray(input.evidenceRefs) || !input.inputRevision.trim()) {
    invalid('Match the developer checks approved for this revision.');
  }
  const remaining = new Set(required);
  for (const row of rows) {
    if (!row || Object.keys(row).length !== 4 || !remaining.delete(row.boundary) ||
        row.outcome !== 'passed' || row.inputRevision !== input.inputRevision ||
        typeof row.evidenceRef !== 'string' || !row.evidenceRef.trim() ||
        !input.evidenceRefs.includes(row.evidenceRef)) {
      invalid('Each developer check needs a passing result and submitted evidence on the same input.');
    }
  }
  return { selfTests: structuredClone(rows) };
}
