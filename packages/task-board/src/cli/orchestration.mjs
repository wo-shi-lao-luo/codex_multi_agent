/** Authorize bounded native-turn signals using the Board read boundary and a private mailbox. */
import { createHash } from 'node:crypto';
import { homedir } from 'node:os';
import path from 'node:path';
import { BoardError } from '../domain/errors.mjs';
import { query } from '../coordination/service.mjs';
import { readConfig } from '../observer/config.mjs';

export const signalOperations = new Set(['orchestrate-arm', 'orchestrate-disarm']);
const validNativeId = value => typeof value === 'string' && /^[a-z0-9_.:-]{1,200}$/i.test(value);

function requireValue(condition, code, message) {
  if (!condition) throw new BoardError(code, message);
}

/** Keep the caller's config pointer within the same profile layout as Observer registration. */
function observerHome(file, requireOptIn) {
  const codexHome = path.resolve(process.env.CODEX_HOME || path.join(homedir(), '.codex'));
  const agentsHome = path.resolve(process.env.AGENTS_HOME || path.join(homedir(), '.agents'));
  const identity = process.platform === 'win32' ? codexHome.toUpperCase() : codexHome;
  const digest = createHash('sha256').update(identity).digest('hex');
  const profile = path.join(agentsHome, 'codex-multi-agent', 'observer', 'v1', digest);
  const expectedConfig = path.join(profile, 'config.json');
  requireValue(typeof file === 'string' && path.isAbsolute(file) &&
    path.relative(expectedConfig, file) === '', 'INVALID_INPUT',
  'Use the registered Observer configuration for this Codex profile.');

  let config;
  try {
    config = readConfig(expectedConfig);
  } catch {
    throw new BoardError('SERVICE_UNAVAILABLE', 'The registered Observer configuration is unavailable.');
  }
  requireValue(path.relative(path.join(profile, 'data'), config.home) === '',
    'SERVICE_UNAVAILABLE', 'The Observer store does not match its registration.');
  requireValue(!requireOptIn || config.dispatchSignals === true,
    'SERVICE_UNAVAILABLE', 'Observer dispatch signals are disabled.');
  return config.home;
}

/** Resolve native principals from active assignments in this goal and this session's host. */
function verifyAgents(tx, profile, goalId, agentIds) {
  const activeAgents = new Set();
  for (const assignment of tx.assignments.list({ active: true })) {
    if (assignment.generation !== tx.board.generation) continue;

    const task = tx.tasks.get(assignment.taskId);
    if (task?.orchestration?.goalId !== goalId || task.archived || task.state !== 'running') continue;

    const worker = tx.workers.get(assignment.workerId);
    const principal = assignment.actualExecutor?.principal;
    if (worker?.principal?.agentId === principal?.agentId &&
        worker?.principal?.hostId === profile.hostId && principal?.hostId === profile.hostId &&
        assignment.executorKey === worker.executorKey &&
        ['direct', 'lead-recorded', 'lead-proxy'].includes(assignment.executionMode) &&
        principal.agentId !== profile.mainSessionId) {
      activeAgents.add(principal.agentId);
    }
  }
  requireValue(agentIds.every(id => activeAgents.has(id)), 'CONFLICT',
    'Each native agent must have an active assignment in this goal and session.');
}

/**
 * Verify the coordinator and exact Board snapshot before publishing signal inputs.
 * The mailbox write takes place after the read transaction and rechecks Board currency on arm.
 */
export async function executeSignalCommand(board, location, operation, input, { verifyLead }) {
  // Do not load node:sqlite before runtime-doctor can report an unavailable runtime.
  const { clearDispatchArm, writeDispatchArm } = await import('../observer/dispatch-signal.mjs');
  const arming = operation === 'orchestrate-arm';
  const { turnId, agentIds, goalId, expectedRevision, allowStop = false } = input;
  requireValue(typeof input.generation === 'string' && input.generation.length > 0 &&
    validNativeId(turnId), 'INVALID_INPUT', 'Board generation and native turn ID are required.');
  if (arming) {
    requireValue(Number.isSafeInteger(expectedRevision) && expectedRevision >= 0 &&
      typeof goalId === 'string' && goalId.trim().length > 0 && goalId.length <= 160 &&
      Array.isArray(agentIds) && agentIds.length >= 1 && agentIds.length <= 32 &&
      agentIds.every(validNativeId) && new Set(agentIds).size === agentIds.length &&
      typeof allowStop === 'boolean', 'INVALID_INPUT',
    'Arm requires a revision, goal, distinct native agent IDs and an optional boolean Stop flag.');
  }

  const { metadata, sessionId } = board.read(tx => {
    const metadata = verifyLead(board, input, tx.board);
    const profile = metadata.sessionProfile;
    requireValue(profile?.sessionKey === location.sessionKey && validNativeId(profile?.mainSessionId),
      'SESSION_CONTEXT_UNAVAILABLE', 'Signals require an exact native Board session binding.');
    if (arming || expectedRevision !== undefined) {
      requireValue(expectedRevision === metadata.boardRevision, 'CONFLICT',
        'Refresh the Board revision.');
    }
    if (arming) {
      verifyAgents(tx, profile, goalId, agentIds);
      if (allowStop) {
        const status = query(tx, 'orchestrate-status', {
          actorId: input.actorId, leadToken: input.leadToken, generation: input.generation,
          goalId, expectedRevision, slots: input.slots,
        });
        requireValue(status.selected.length > 0, 'CONFLICT',
          'Stop continuation requires eligible work and confirmed capacity.');
      }
    }
    return { metadata, sessionId: profile.mainSessionId };
  });

  const home = observerHome(input.observerConfig, arming);
  const binding = { projectRoot: path.resolve(location.projectRoot), sessionId, turnId };
  const result = arming ? writeDispatchArm(home, {
    ...binding, boardPath: location.boardPath, sessionKey: location.sessionKey,
    boardId: metadata.boardId, generation: metadata.generation,
    boardRevision: metadata.boardRevision, agentIds, allowStop,
  }) : clearDispatchArm(home, binding);
  return { metadata, result };
}
