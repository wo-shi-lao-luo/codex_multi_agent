/** A Lead proposes work from a snapshot. Validate the same physical inputs again before the claim. */
import { BoardError } from '../domain/errors.mjs';
import { assertWorkspaceBinding } from '../storage/workspaces.mjs';
import { preflightWorkspace } from './workspace-preflight.mjs';

// A main-only project can be an ordinary directory or contain the user's uncommitted work.
// Separate execution roots and write destinations must have explicit Git pins.
export function executionRoots(task) {
  return [...new Set([task.workspaceId, ...task.scope.write.map(row =>
    row.workspaceId ?? task.workspaceId)])].filter(id => id && id !== 'main');
}

/** Only registered roots and bounded, nonsecret runtime declarations may be stored. */
export function verifyDispatchInputs(tx, selection, checks = []) {
  const expected = new Set(selection.requiredWorkspaces);
  if (!Array.isArray(checks) || checks.length > 6) {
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
    const result = preflightWorkspace(root, request);
    if (!result.ready) {
      throw new BoardError('CONFLICT', 'Refresh checkout and runtime prerequisites.', {
        workspaceId, problems: result.problems,
      });
    }
  }
  if ([...expected].some(id => !seen.has(id))) {
    throw new BoardError('INVALID_INPUT', 'A pinned check is required for each secondary workspace.');
  }
}
