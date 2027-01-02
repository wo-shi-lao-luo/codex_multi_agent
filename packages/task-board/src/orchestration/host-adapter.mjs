/** Return inert actions to the native Lead. A successful invitation is not a host call.
 * An external runtime must implement the same receipt boundary before it can be selected. */
import { BoardError } from '../domain/errors.mjs';

export function hostActions(provider, invitations) {
  if (provider !== undefined && provider !== 'native') {
    throw new BoardError('INVALID_INPUT', 'Only native Lead dispatch is implemented.');
  }
  return invitations.map(({ selection, attempt }) => ({
    ...selection, attemptId: attempt.attemptId, taskId: selection.id,
    next: selection.action === 'spawn' ? 'spawn-and-bind' : 'confirm-idle-and-bind',
    // Do not grant permission to edit in a spawn prompt; wait for a real binding.
    delivery: 'await-binding',
  }));
}
