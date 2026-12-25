/** Presentation is optional. Existing ownership and approval checks are never optional. */
export function resolveBoardPolicy(config, request) {
  const execution = request.existing !== false ? 'legacy'
    : request.coordinated !== false ? 'coordinate' : 'direct';
  const off = reason => ({ mode: 'off', presentation: 'off', shouldOpen: false, execution, reason });
  if (config?.enabled !== true || request.optOut === true) return off('DISABLED');
  if (request.execution !== true || request.child !== false) return off('NOT_MAIN_EXECUTION');

  const choices = ['off', 'manual', 'auto'];
  const allowed = choices.indexOf(config.presentation);
  const requested = choices.indexOf(request.presentation ?? config.presentation);
  if (Math.min(allowed, requested) < 0) return off('INVALID_POLICY');
  return { mode: 'observe', execution, shouldOpen: false,
    presentation: choices[Math.min(allowed, requested)] };
}
