/** Bridge an authenticated Lead arm to the exact native session and turn without writing Board state. */
import { createHash, randomUUID } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { openBoard } from '../storage/index.mjs';
import { inspectPath } from '../storage/paths.mjs';

const armLifetimeMs = 10 * 60 * 1000;
const maxRecordBytes = 8192;
const validId = (value) => typeof value === 'string' && /^[a-z0-9_.:-]{1,200}$/i.test(value);
const digest = (values) => createHash('sha256').update(JSON.stringify(values)).digest('hex');
const executionModes = new Set(['default', 'acceptEdits', 'dontAsk', 'bypassPermissions']);
const context = 'Team Board scheduling signal: a known child reached a native stop. '
  + 'Read the current authenticated Board status and use the normal scheduling workflow '
  + 'for any still-eligible work. A native stop does not establish a result or free a lease.';

/** Keep session and child identifiers out of filenames, and reject linked private storage. */
function locations(home, { projectRoot, sessionId }) {
  if (typeof home !== 'string' || !path.isAbsolute(home)
      || typeof projectRoot !== 'string' || !path.isAbsolute(projectRoot) || !validId(sessionId)) {
    throw new TypeError('Dispatch requires an absolute workspace and exact native session.');
  }
  const root = fs.realpathSync.native(inspectPath(projectRoot));
  const directory = inspectPath(path.join(home, 'dispatch-v1'));
  const key = digest([root, sessionId]);
  const file = inspectPath(path.join(directory, key + '.json'));
  return { root, directory, file, lock: inspectPath(file + '.lock') };
}

function cancellationFile(location, turnKey) {
  if (typeof turnKey !== 'string' || !/^[a-f0-9]{64}$/.test(turnKey)) {
    throw new TypeError('Invalid dispatch turn binding.');
  }
  return inspectPath(location.file + '.' + turnKey + '.cancel');
}

function readArm(location) {
  try {
    const stat = fs.statSync(location.file);
    if (!stat.isFile() || stat.size > maxRecordBytes) throw new Error('Invalid dispatch arm.');
    const record = JSON.parse(fs.readFileSync(location.file, 'utf8'));
    if (record?.schema !== 1 || !Number.isSafeInteger(record.expiresAt)
        || !Array.isArray(record.childKeys) || typeof record.allowStop !== 'boolean'
        || typeof record.notified !== 'boolean' || typeof record.continued !== 'boolean'
        || (record.completedChild !== null && !record.childKeys.includes(record.completedChild))) {
      throw new Error('Unknown dispatch arm state.');
    }
    return record;
  } catch (error) {
    if (error.code === 'ENOENT') return null;
    throw error;
  }
}

/** Serialize writers across hook processes without waiting. Loss of the lock suppresses output. */
function withArmLock(location, callback) {
  const lock = fs.openSync(location.lock, 'wx', 0o600);
  try {
    return callback();
  } finally {
    fs.closeSync(lock);
    fs.unlinkSync(location.lock);
  }
}

function writeArm(location, arm) {
  const temporary = inspectPath(path.join(location.directory, randomUUID() + '.tmp'));
  const contents = JSON.stringify(arm);
  if (Buffer.byteLength(contents) > maxRecordBytes) throw new Error('Oversized dispatch arm.');
  try {
    fs.writeFileSync(temporary, contents, { flag: 'wx', mode: 0o600 });
    fs.renameSync(temporary, location.file);
  } finally {
    fs.rmSync(temporary, { force: true });
  }
}

/** The hook reads current Board identity and revision using the normal read-only storage boundary. */
function currentBoard(location, sessionId, arm) {
  const board = openBoard({
    projectRoot: location.root, boardPath: arm.boardPath, sessionKey: arm.sessionKey, readOnly: true,
  });
  try {
    const current = board.metadata();
    return current.sessionProfile?.mainSessionId === sessionId && current.boardId === arm.boardId
      && current.generation === arm.generation && current.boardRevision === arm.boardRevision;
  } finally {
    board.close();
  }
}

/**
 * Publish a bounded authorization from the CLI after authenticating the Lead and proving eligibility
 * at the supplied Board revision. The caller supplies native agent IDs from bound assignments.
 */
export function writeDispatchArm(home, input) {
  const { turnId, boardPath, sessionKey, boardId, generation, boardRevision, agentIds, allowStop } =
    input;
  if (!validId(turnId) || typeof boardPath !== 'string' || !boardPath
      || typeof sessionKey !== 'string' || !/^[a-f0-9]{64}$/.test(sessionKey)
      || !validId(boardId) || !validId(generation)
      || !Number.isSafeInteger(boardRevision) || boardRevision < 0
      || !Array.isArray(agentIds) || agentIds.length === 0 || agentIds.length > 32
      || !agentIds.every(validId) || typeof allowStop !== 'boolean') {
    throw new TypeError('Invalid dispatch arm.');
  }
  const location = locations(home, input);
  const turnKey = digest([turnId]);
  const cancelled = cancellationFile(location, turnKey);
  const childKeys = [...new Set(agentIds.map((agentId) => digest([agentId])))];
  const expiresAt = Date.now() + armLifetimeMs;
  fs.mkdirSync(location.directory, { recursive: true, mode: 0o700 });
  return withArmLock(location, () => {
    if (fs.existsSync(cancelled)) return { armed: false, changed: false };
    const previous = readArm(location);
    const sameTurn = previous?.turnKey === turnKey;
    const sameWave = sameTurn && previous.expiresAt > Date.now() && previous.generation === generation &&
      previous.boardId === boardId && previous.boardRevision === boardRevision;
    const completedChild = sameWave && childKeys.includes(previous.completedChild)
      ? previous.completedChild : null;
    const arm = {
      schema: 1, turnKey, boardPath, sessionKey, boardId, generation, boardRevision, childKeys,
      allowStop, expiresAt, completedChild, notified: sameWave && previous.notified === true,
      continued: sameTurn && previous.continued === true,
    };
    if (!currentBoard(location, input.sessionId, arm)) return { armed: false, changed: false };
    writeArm(location, arm);
    if (previous && !sameTurn) {
      fs.rmSync(cancellationFile(location, previous.turnKey), { force: true });
    }
    return { armed: true, expiresAt };
  });
}

/** Revoke this native turn even if a hook currently holds its state lock. */
export function clearDispatchArm(home, input) {
  if (!validId(input.turnId)) throw new TypeError('Disarm requires an exact native turn.');
  const location = locations(home, input);
  const arm = readArm(location);
  if (!arm || digest([input.turnId]) !== arm.turnKey) return { armed: false, changed: false };
  return revoke(location, arm);
}

function revoke(location, arm) {
  try {
    const marker = fs.openSync(cancellationFile(location, arm.turnKey), 'wx', 0o600);
    fs.closeSync(marker);
    return { armed: false, changed: true };
  } catch (error) {
    if (error.code === 'EEXIST') return { armed: false, changed: false };
    throw error;
  }
}

/**
 * Return a bounded native output or null. The caller checks current Observer opt-in. Child stop
 * only marks a trusted wake-up. Main PostToolUse and Stop separately require the armed parent turn.
 */
export function dispatchSignal(home, event) {
  const name = event.hook_event_name;
  if (!['SubagentStop', 'PostToolUse', 'Stop', 'Interrupt', 'SessionEnd'].includes(name)) return null;
  const location = locations(home, { projectRoot: event.cwd, sessionId: event.session_id });
  const active = readArm(location);
  if (!active) return null;
  const mainTurn = validId(event.turn_id) && digest([event.turn_id]) === active.turnKey
    && event.agent_id == null;
  if ((name === 'Interrupt' && mainTurn) || (name === 'SessionEnd' && event.agent_id == null)) {
    revoke(location, active);
    return null;
  }
  const childKey = name === 'SubagentStop' && validId(event.agent_id)
    && event.stop_hook_active === false ? digest([event.agent_id]) : null;
  if (!mainTurn && !childKey) return null;

  return withArmLock(location, () => {
    const arm = readArm(location);
    if (!arm || arm.turnKey !== active.turnKey || Date.now() >= arm.expiresAt) return null;
    const cancelled = cancellationFile(location, arm.turnKey);
    if (fs.existsSync(cancelled)) return null;
    if (childKey) {
      if (!arm.completedChild && arm.childKeys.includes(childKey)) {
        writeArm(location, { ...arm, completedChild: childKey });
      }
      return null;
    }
    if (!arm.completedChild || !executionModes.has(event.permission_mode)) return null;
    if (name === 'PostToolUse' && arm.notified) return null;
    if (name === 'Stop'
        && (arm.allowStop !== true || arm.continued || event.stop_hook_active !== false)) return null;
    if (!currentBoard(location, event.session_id, arm) || fs.existsSync(cancelled)) return null;
    if (name === 'PostToolUse') {
      writeArm(location, { ...arm, notified: true });
      return fs.existsSync(cancelled) ? null : {
        hookSpecificOutput: { hookEventName: 'PostToolUse', additionalContext: context },
      };
    }
    if (name === 'Stop') {
      writeArm(location, { ...arm, notified: true, continued: true });
      return fs.existsSync(cancelled) ? null : { decision: 'block', reason: context };
    }
    return null;
  });
}
