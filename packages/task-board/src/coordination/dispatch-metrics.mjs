/** Summarize Board phase reports and their coverage within a bounded audit window. */
const work = new Set(['design', 'implementation', 'test-authoring', 'testing', 'verification',
  'review', 'integration', 'retest', 'self-test', 'integration-smoke', 'user-trial',
  'impact-test', 'rework', 'handoff']);
const phases = new Set([...work, 'waiting', 'waiting-resource', 'waiting-human', 'waiting-tool', 'blocked']);

/** Append a phase checkpoint for the assignment after a report, block or submit. */
export function recordPhase(tx, task, assignmentId) {
  const phase = task.state === 'running' ? task.phase : task.state;
  tx.audit('dispatch-phase', { taskId: task.id, assignmentId, revision: task.taskRevision,
    phase: phases.has(phase) ? phase : null });
}

/** A submission can close a prior phase but cannot by itself establish a phase. */
export function isPhaseCheckpoint(event) {
  return event.type === 'dispatch-phase' && phases.has(event.data?.phase);
}

/** Sum reported wall-clock overlap once using distinct, durable executor identities. */
function overlap(points) {
  let previous;
  let total = 0;
  const active = new Map();
  for (const [at, executorKey, delta] of points.sort((a, b) => a[0] - b[0])) {
    if (active.size >= 2) total += at - previous;
    const count = (active.get(executorKey) ?? 0) + delta;
    if (count) active.set(executorKey, count);
    else active.delete(executorKey);
    previous = at;
  }
  return total;
}

/** Pair consecutive assignment checkpoints. Unobserved work and host execution remain unknown. */
export function summarizePhases(events, taskId, assignmentId, {
  assignments = [], truncated = null, eventLimit = 600,
} = {}) {
  const inScope = assignmentId !== null;
  const selectedAssignments = assignments.filter(row => inScope &&
    (taskId === undefined || row.taskId === taskId) &&
    (assignmentId === undefined || row.id === assignmentId));
  const assignmentById = new Map(selectedAssignments.map(row => [row.id, row]));
  const last = new Map();
  const points = [];
  const phaseMs = {};
  const transitions = { transfer: 0, 'replan-apply': 0, return: 0, reopen: 0 };
  const pairedAssignments = new Set();
  const workingExecutors = new Set();
  let incomplete = false;
  let eventCount = 0;
  let first, end;
  for (const { type, at, data } of events) {
    const time = Date.parse(at);
    if (!Number.isFinite(time) || !data || !inScope ||
      (taskId !== undefined && (data.taskId ?? data.attempt?.taskId) !== taskId) ||
      (assignmentId !== undefined && data.assignmentId !== assignmentId)) continue;
    eventCount++;
    first = Math.min(first ?? time, time);
    end = Math.max(end ?? time, time);
    if (Object.hasOwn(transitions, type)) transitions[type]++;
    if (type !== 'dispatch-phase' || !data.assignmentId) continue;
    const prior = last.get(data.assignmentId);
    last.set(data.assignmentId, { ...data, time });
    if (!prior || !phases.has(prior.phase)) continue;
    if (prior.taskId !== data.taskId || data.revision !== prior.revision + 1 || time < prior.time) {
      incomplete = true;
      continue;
    }

    const elapsed = time - prior.time;
    phaseMs[prior.phase] = (phaseMs[prior.phase] ?? 0) + elapsed;
    if (!elapsed) continue;
    pairedAssignments.add(data.assignmentId);
    if (!work.has(prior.phase)) continue;
    const assignment = assignmentById.get(data.assignmentId);
    if (!assignment?.executorKey || assignment.taskId !== data.taskId) {
      incomplete = true;
      continue;
    }
    const { executorKey } = assignment;
    workingExecutors.add(executorKey);
    points.push([prior.time, executorKey, 1], [time, executorKey, -1]);
  }

  const pairedAssignmentCount = selectedAssignments.filter(row =>
    pairedAssignments.has(row.id)).length;
  const complete = truncated === false && !incomplete &&
    pairedAssignmentCount === selectedAssignments.length &&
    ![...last.values()].some(row => work.has(row.phase));
  const reported = overlap(points);
  // An observed intersection is reportable even when evidence for other intervals is incomplete.
  let overlapState = 'unknown';
  if (reported > 0) overlapState = 'observed';
  else if (complete && workingExecutors.size >= 2) overlapState = 'none-observed';
  return {
    scope: assignmentId !== undefined ? 'attempt' : taskId ? 'task' : 'board',
    windowMs: end > first ? end - first : null,
    eventCount,
    eventLimit,
    truncated,
    phaseMs,
    assignmentCount: selectedAssignments.length,
    pairedAssignmentCount,
    workingExecutorCount: workingExecutors.size,
    overlapState,
    reportedOverlapMs: overlapState === 'unknown' ? null : reported,
    transitions: assignmentId === undefined ? transitions : null,
    modelUsage: null,
  };
}
