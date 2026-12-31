/** A Lead proposes work from a snapshot. Validate the same physical inputs again before the claim. */
import { BoardError } from '../domain/errors.mjs';
import { collectTaskWorkspaceIds } from '../domain/workspace-scope.mjs';
import { assertWorkspaceBinding } from '../storage/workspaces.mjs';
import { preflightWorkspace } from './workspace-preflight.mjs';

// A main-only project can be an ordinary directory or contain the user's uncommitted work.
// Pin directly declared inputs too. Dependency history has its own evidence bindings.
export function executionRoots(task) {
  const roots = collectTaskWorkspaceIds(task);
  return roots.filter(id => id !== 'main' || (task.workspaceId ?? 'main') !== 'main');
}

export const MAX_DISPATCH_CHECKS = 6;

/** Only registered roots and bounded, nonsecret runtime declarations may be stored. */
export function verifyDispatchInputs(tx, selection, checks = [], assignedWrites = []) {
  const expected = new Set(selection.requiredWorkspaces);
  if (!Array.isArray(checks) || checks.length > MAX_DISPATCH_CHECKS) {
    throw new BoardError('INVALID_INPUT', 'Declare up to six workspace checks per dispatch.');
  }
  const seen = new Set();
  for (const check of checks) {
    const { workspaceId, ...request } = check ?? {};
    if (seen.has(workspaceId) || !(expected.has(workspaceId) || workspaceId === 'main')) {
      throw new BoardError('INVALID_INPUT', 'Expected distinct dispatch workspace IDs.');
    }
    seen.add(workspaceId);
    const { root } = assertWorkspaceBinding(tx, workspaceId);
    // Only a post-claim recheck supplies approved outputs. No caller payload can relax preflight.
    const outputs = assignedWrites.filter(row => row.workspaceId === workspaceId).map(row => row.path);
    const result = preflightWorkspace(root, request, outputs);
    if (!result.ready) {
      throw new BoardError('CONFLICT', 'Refresh checkout and runtime prerequisites.', {
        workspaceId, problems: result.problems,
      });
    }
  }
  if ([...expected].some(id => !seen.has(id))) {
    throw new BoardError('INVALID_INPUT', 'A pinned check is required for each declared checkout.');
  }
}
