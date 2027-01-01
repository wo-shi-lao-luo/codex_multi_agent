/** Only paired checkpoints describe reported phases. They do not establish CPU or model use. */
const work = new Set(['design', 'implementation', 'test-authoring', 'testing', 'verification',
  'review', 'integration', 'retest', 'self-test', 'integration-smoke', 'user-trial',
  'impact-test', 'rework', 'handoff']);
const phases = new Set([...work, 'waiting', 'waiting-resource', 'waiting-human', 'waiting-tool', 'blocked']);

export function recordPhase(tx, task, assignmentId) {
  const phase = task.state === 'running' ? task.phase : task.state;
  tx.audit('dispatch-phase', { taskId: task.id, assignmentId, revision: task.taskRevision,
    phase: phases.has(phase) ? phase : null });
}

/** Sum wall-clock overlap once even when three or more intervals coincide. */
function overlap(points) {
  if (!points.length) return null;
  let previous;
  let total = 0;
  let active = 0;
  for (const [at, delta] of points.sort((a, b) => a[0] - b[0])) {
    if (active >= 2) total += at - previous;
    active += delta;
    previous = at;
  }
  return total;
}

export function summarizePhases(events, taskId, assignmentId) {
  const last = new Map();
  const points = [];
  const phaseMs = {};
  const counts = { transfer: 0, 'replan-apply': 0, return: 0, reopen: 0 };
  let first, end;
  for (const { type, at, data } of events) {
    const time = Date.parse(at);
    if (!Number.isFinite(time) || !data || assignmentId === null ||
      (taskId && (data.taskId ?? data.attempt?.taskId) !== taskId) ||
      (assignmentId && data.assignmentId !== assignmentId)) continue;
    first ??= time;
    end = time;
    if (Object.hasOwn(counts, type)) counts[type]++;
    if (type !== 'dispatch-phase' || !data.assignmentId) continue;
    const prior = last.get(data.assignmentId);
    last.set(data.assignmentId, { ...data, time });
    if (!prior || !phases.has(prior.phase) || prior.taskId !== data.taskId ||
      data.revision !== prior.revision + 1 || time < prior.time) continue;
    phaseMs[prior.phase] = (phaseMs[prior.phase] ?? 0) + time - prior.time;
    if (work.has(prior.phase)) points.push([prior.time, 1], [time, -1]);
  }
  return { windowMs: end >= first && end !== first ? end - first : null, phaseMs,
    reportedOverlapMs: overlap(points), transitions: assignmentId === undefined ? counts : null,
    modelUsage: null, eventLimit: 600 };
}
