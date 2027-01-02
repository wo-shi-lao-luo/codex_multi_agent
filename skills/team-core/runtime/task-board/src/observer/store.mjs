/** Persist advisory task summaries and minimized Hook observations outside the coordination database. */
import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { DatabaseSync } from 'node:sqlite';
import { inspectPath } from '../storage/paths.mjs';

const applicationId = 0x544f4253; // TOBS
const schemaVersion = 2;
const databaseName = 'observer-v1.sqlite';
const day = 24 * 60 * 60 * 1_000;
const eventLifetime = 7 * day;
const sessionLifetime = 30 * day;
const eventLimit = 5_000;
const taskLimit = 500;
const statuses = new Set(['queued', 'running', 'blocked', 'verify', 'manual', 'done', 'unknown']);
const openOutcomes = new Set(['queued', 'opened', 'unknown', 'failed', 'connected']);
const events = new Set([
  'SessionStart', 'UserPromptSubmit', 'PreToolUse', 'PostToolUse', 'PostToolUseFailure', 'SubagentStart',
  'SubagentStop', 'Stop', 'Interrupt', 'SessionEnd',
]);
const tools = new Set([
  'Bash', 'apply_patch', 'exec_command', 'spawn_agent', 'send_input', 'wait', 'wait_agent',
  'close_agent', 'interrupt_agent', 'update_plan',
]);
const pragma = (db, name) => Object.values(db.prepare(`PRAGMA ${name}`).get())[0];
const digest = (values) => createHash('sha256').update(JSON.stringify(values)).digest('hex');
const object = (value) => value && typeof value === 'object' && !Array.isArray(value);
const validId = (value) => typeof value === 'string' && /^[a-z0-9_.:-]{1,200}$/i.test(value);
const iso = (millis) => new Date(millis).toISOString();
const recentEventLimit = 100;

function isToolEvent(event) {
  return event === 'PreToolUse' || event === 'PostToolUse' || event === 'PostToolUseFailure';
}

/** Hash the exact session ID and canonical worktree path; keep raw workspace paths off disk. */
function sessionKey({ projectRoot, sessionId }) {
  if (!validId(sessionId) || typeof projectRoot !== 'string' || !path.isAbsolute(projectRoot)) {
    throw new TypeError('Observer requires an absolute workspace and a stable session id.');
  }
  const workspace = fs.realpathSync.native(projectRoot);
  if (!fs.statSync(workspace).isDirectory()) throw new TypeError('Invalid observer workspace.');
  return digest([workspace, sessionId]);
}

function summary(value, limit, required = false) {
  if (value === undefined && !required) return '';
  if (typeof value !== 'string') throw new TypeError('Expected observer display text.');
  const text = value.replace(/[\p{Cc}\p{Bidi_Control}]/gu, (character) =>
    character === '\n' || character === '\t' ? character : '').trim();
  if ((required && !text) || text.length > limit) {
    throw new RangeError('Observer display text is empty or too long.');
  }
  return text;
}

/** Project only explicitly supported display fields. References contain prepared text, never paths. */
function taskSummary(input, existing) {
  const { taskId, status } = input;
  if (!validId(taskId) || !statuses.has(status)) throw new TypeError('Invalid observer task.');
  const task = {
    id: taskId,
    title: summary(input.title ?? existing?.title, 200, true),
    role: summary(input.role ?? existing?.role, 100),
    status,
    progress: summary(input.progress ?? existing?.progress, 1_000),
    next: summary(input.next ?? existing?.next, 1_000),
    refs: existing?.refs ?? [],
  };
  if (input.refs !== undefined) {
    if (!Array.isArray(input.refs) || input.refs.length > 8) {
      throw new RangeError('Invalid observer reference list.');
    }
    task.refs = input.refs.map((ref) => ({
      label: summary(ref?.label, 200, true),
      preview: summary(ref?.preview, 4_000),
    }));
  }
  if (input.manual !== undefined && input.manual !== null) {
    if (!object(input.manual)) throw new TypeError('Invalid observer manual check.');
    task.manual = Object.fromEntries(['start', 'action', 'expected', 'pending'].map((key) =>
      [key, summary(input.manual[key], 1_000)]));
  } else if (input.manual === undefined && existing?.manual) {
    task.manual = existing.manual;
  }
  return task;
}

/** Reuse SQLite's locking for each complete update and every revision-consistent read. */
function transaction(db, action, write = true) {
  db.exec(write ? 'BEGIN IMMEDIATE' : 'BEGIN');
  try {
    const result = action();
    db.exec('COMMIT');
    return result;
  } catch (error) {
    db.exec('ROLLBACK');
    throw error;
  }
}

/** Persist a refusal independently of the disposable task and activity rows. */
function installOptOuts(db) {
  db.exec(`
    CREATE TABLE opt_outs (session_key TEXT PRIMARY KEY) STRICT;
    INSERT INTO opt_outs (session_key) SELECT key FROM sessions WHERE presentation = 'stopped';
    PRAGMA user_version = ${schemaVersion};
  `);
}

/** Reject foreign or future databases before configuring the persistent journal. */
function initialize(db) {
  transaction(db, () => {
    const version = pragma(db, 'user_version');
    const kind = pragma(db, 'application_id');
    if (version === schemaVersion && kind === applicationId) return;
    if (version === 1 && kind === applicationId) {
      installOptOuts(db);
      return;
    }
    if (version !== 0 || kind !== 0 || db.prepare('SELECT 1 FROM sqlite_schema LIMIT 1').get()) {
      throw new Error('Unsupported observer database.');
    }
    db.exec(`
      CREATE TABLE observer_metadata (last_viewer_epoch INTEGER NOT NULL) STRICT;
      INSERT INTO observer_metadata VALUES (0);

      CREATE TABLE sessions (
        key TEXT PRIMARY KEY,
        project_name TEXT NOT NULL,
        session_name TEXT NOT NULL,
        observing INTEGER NOT NULL DEFAULT 1 CHECK (observing IN (0, 1)),
        presentation TEXT NOT NULL DEFAULT 'new' CHECK (presentation IN (
          'new', 'requested', 'queued', 'opened', 'unknown', 'failed', 'connected', 'stopped'
        )),
        viewer_epoch INTEGER NOT NULL DEFAULT 0,
        updated_at INTEGER NOT NULL,
        revision INTEGER NOT NULL DEFAULT 1
      ) STRICT;
      CREATE INDEX sessions_by_age ON sessions(updated_at);

      -- Allocate across all sessions so deleting an idle row cannot recycle an issued generation.
      CREATE TRIGGER save_viewer_epoch AFTER UPDATE OF viewer_epoch ON sessions
      BEGIN
        UPDATE observer_metadata SET last_viewer_epoch = NEW.viewer_epoch;
      END;

      CREATE TABLE tasks (
        session_key TEXT NOT NULL REFERENCES sessions(key) ON DELETE CASCADE,
        id TEXT NOT NULL,
        display_json TEXT NOT NULL,
        updated_at INTEGER NOT NULL,
        PRIMARY KEY (session_key, id)
      ) STRICT;

      CREATE TABLE activity (
        id INTEGER PRIMARY KEY,
        session_key TEXT NOT NULL REFERENCES sessions(key) ON DELETE CASCADE,
        fingerprint TEXT,
        role TEXT NOT NULL,
        agent_key TEXT,
        turn_key TEXT,
        event TEXT NOT NULL,
        tool TEXT NOT NULL,
        received_at INTEGER NOT NULL,
        UNIQUE (session_key, fingerprint)
      ) STRICT;
      CREATE INDEX activity_by_session_time ON activity(session_key, received_at DESC, id DESC);
      CREATE INDEX activity_by_age ON activity(received_at);

      PRAGMA application_id = ${applicationId};
    `);
    installOptOuts(db);
  });
}

/** Reserve private files and verify reserved sidecars before SQLite can access them. */
function storageFile(home, existingOnly) {
  if (typeof home !== 'string' || !path.isAbsolute(home)) {
    throw new TypeError('Observer requires an absolute storage directory.');
  }
  const directory = inspectPath(home);
  const file = path.join(directory, databaseName);
  for (const suffix of ['', '-wal', '-shm', '-journal']) {
    const candidate = inspectPath(file + suffix);
    const status = fs.lstatSync(candidate, { throwIfNoEntry: false });
    if (status && !status.isFile()) throw new Error('Unsupported observer database path.');
    if (suffix === '' && !status && existingOnly) return null;
  }
  if (!existingOnly) {
    fs.mkdirSync(directory, { recursive: true, mode: 0o700 });
    try {
      fs.closeSync(fs.openSync(inspectPath(file), 'wx', 0o600));
    } catch (error) {
      if (error.code !== 'EEXIST') throw error;
    }
  }
  return file;
}

/** Fingerprints coalesce repeated stable event receipts without persisting invocation identifiers. */
function eventFingerprint(raw, event, agentId) {
  if (isToolEvent(event)) {
    return validId(raw.tool_use_id) ? digest([event, raw.tool_use_id]) : null;
  }
  if (!validId(raw.turn_id)) return null;
  return digest([event, raw.turn_id, agentId, raw.stop_hook_active === true]);
}

/** Initialize or upgrade the private observer store. Hooks use existingOnly and never migrate it. */
export function openStore(home, { existingOnly = false } = {}) {
  const file = storageFile(home, existingOnly);
  if (!file) return null;
  const db = new DatabaseSync(file, { enableForeignKeyConstraints: true });
  try {
    // Brief contention may drop advisory Hook events, without delaying the development turn.
    db.exec(`PRAGMA busy_timeout = ${existingOnly ? 120 : 1_000}`);
    if (!existingOnly &&
        (pragma(db, 'application_id') !== applicationId ||
          pragma(db, 'user_version') !== schemaVersion)) {
      initialize(db);
    }
    if (pragma(db, 'application_id') !== applicationId ||
        pragma(db, 'user_version') !== schemaVersion) {
      throw new Error('Unsupported observer database.');
    }
    if (!existingOnly && pragma(db, 'journal_mode') !== 'wal') {
      db.exec('PRAGMA journal_mode = WAL');
    }
    if (pragma(db, 'journal_mode') !== 'wal') throw new Error('Observer requires WAL mode.');
    db.exec('PRAGMA synchronous = NORMAL');
    return methods(db);
  } catch (error) {
    db.close();
    throw error;
  }
}

/** Operations share one connection, with independent transactions for cross-process access. */
function methods(db) {
  const findSession = db.prepare('SELECT * FROM sessions WHERE key = ?');
  const findOptOut = db.prepare('SELECT 1 FROM opt_outs WHERE session_key = ?');
  const bump = db.prepare('UPDATE sessions SET updated_at = ?, revision = revision + 1 WHERE key = ?');
  const findTask = db.prepare('SELECT display_json FROM tasks WHERE session_key = ? AND id = ?');
  const countTasks = db.prepare('SELECT count(*) AS count FROM tasks WHERE session_key = ?');
  const upsertTask = db.prepare(`
    INSERT INTO tasks (session_key, id, display_json, updated_at) VALUES (?, ?, ?, ?)
    ON CONFLICT(session_key, id) DO UPDATE SET
      display_json = excluded.display_json, updated_at = excluded.updated_at
  `);
  const addActivity = db.prepare(`
    INSERT INTO activity (session_key, fingerprint, role, agent_key, turn_key, event, tool, received_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?) ON CONFLICT (session_key, fingerprint) DO NOTHING
  `);
  const expireEvents = db.prepare('DELETE FROM activity WHERE session_key = ? AND received_at < ?');
  const expireIdleEvents = db.prepare(`
    DELETE FROM activity WHERE id IN (
      SELECT id FROM activity WHERE received_at < ? ORDER BY received_at LIMIT 1_000
    ) RETURNING session_key
  `);
  const trimEvents = db.prepare(`
    DELETE FROM activity WHERE session_key = ? AND id IN (
      SELECT id FROM activity WHERE session_key = ? ORDER BY received_at DESC, id DESC
      LIMIT -1 OFFSET ?
    )
  `);

  /** Register observation, optionally seeding a task when the old Board does not already own it. */
  function register(input, { seed = true, pending = false } = {}) {
    const key = sessionKey(input);
    const projectName = summary(input.projectName, 200, true);
    const sessionName = summary(input.sessionName, 200, true);
    const task = seed ? taskSummary({
      taskId: input.taskId, title: input.title, role: pending ? '' : '主 Agent',
      status: pending ? 'queued' : 'running',
    }) : null;
    const now = Date.now();
    return transaction(db, () => {
      const stopped = findOptOut.get(key) || findSession.get(key)?.presentation === 'stopped';
      if (stopped && input.resume !== true) return false;
      if (stopped) db.prepare('DELETE FROM opt_outs WHERE session_key = ?').run(key);
      // Clear only a bounded batch of idle observer sessions. SQLite reuses the freed pages.
      db.prepare(`DELETE FROM sessions WHERE key IN (
        SELECT key FROM sessions WHERE key <> ? AND updated_at < ? ORDER BY updated_at LIMIT 4
      )`).run(key, now - sessionLifetime);
      db.prepare(`
        INSERT INTO sessions (key, project_name, session_name, updated_at) VALUES (?, ?, ?, ?)
        ON CONFLICT(key) DO UPDATE SET
          project_name = excluded.project_name, session_name = excluded.session_name, observing = 1,
          presentation = CASE WHEN sessions.presentation = 'stopped' THEN 'new'
            ELSE sessions.presentation END,
          updated_at = excluded.updated_at, revision = sessions.revision + 1
      `).run(key, projectName, sessionName, now);
      if (task) {
        const prior = findTask.get(key, task.id);
        // Only a checked registration without a matching Board task can change
        // the placeholder. Ordinary reconnects preserve real direct milestones.
        if (!prior || pending !== (JSON.parse(prior.display_json).status === 'queued')) {
          writeTask(key, task, now, Boolean(prior));
        }
      }
      expireEvents.run(key, now - eventLifetime);
      // Sweep a small batch from idle sessions when normal work starts, without waking a listener.
      const expired = expireIdleEvents.all(now - eventLifetime);
      const bumpRevision = db.prepare('UPDATE sessions SET revision = revision + 1 WHERE key = ?');
      for (const expiredKey of new Set(expired.map((row) => row.session_key))) {
        bumpRevision.run(expiredKey);
      }
      return true;
    });
  }

  /** Record an explicit stop, even before a session has collected or displayed anything. */
  function unregister(input) {
    const key = sessionKey(input);
    transaction(db, () => {
      db.prepare('INSERT OR IGNORE INTO opt_outs (session_key) VALUES (?)').run(key);
      db.prepare(`
        UPDATE sessions SET observing = 0, presentation = 'stopped',
          updated_at = ?, revision = revision + 1,
          viewer_epoch = (SELECT last_viewer_epoch + 1 FROM observer_metadata)
        WHERE key = ? AND presentation <> 'stopped'
      `).run(Date.now(), key);
    });
  }

  /** Read persisted presentation as a separate fact from task status or user-visible loading. */
  function presentation(input) {
    const key = sessionKey(input);
    return db.prepare(`
      SELECT COALESCE(
        (SELECT 'stopped' FROM opt_outs WHERE session_key = ?),
        (SELECT presentation FROM sessions WHERE key = ?),
        'missing'
      ) AS status
    `).get(key, key).status;
  }

  /** Read the projection revision without reconstructing task and activity payloads for SSE. */
  function revision(input) {
    return db.prepare('SELECT revision FROM sessions WHERE key = ?')
      .get(sessionKey(input))?.revision ?? 0;
  }

  /** Read the latest viewer authorization generation, or zero before any claim or revocation. */
  function viewerEpoch(input) {
    return db.prepare('SELECT viewer_epoch FROM sessions WHERE key = ?')
      .get(sessionKey(input))?.viewer_epoch ?? 0;
  }

  /** Revoke all issued URLs without changing collection or the previously attempted opening state. */
  function invalidateView(input) {
    const result = db.prepare(`
      UPDATE sessions SET viewer_epoch = (SELECT last_viewer_epoch + 1 FROM observer_metadata)
      WHERE key = ?
    `).run(sessionKey(input));
    return Boolean(result.changes);
  }

  /** Claim automatic presentation once across processes; a human may explicitly request reopen. */
  function claimView(input, explicit = false) {
    const row = db.prepare(`
      UPDATE sessions SET presentation = 'requested',
        viewer_epoch = (SELECT last_viewer_epoch + 1 FROM observer_metadata)
      WHERE key = ? AND observing = 1 AND presentation <> 'stopped'
        AND (presentation = 'new' OR ? = 1)
      RETURNING viewer_epoch
    `).get(sessionKey(input), explicit === true ? 1 : 0);
    return row?.viewer_epoch ?? null;
  }

  /** Compatibility wrapper for callers which need the claim decision without its generation. */
  function claimOpen(input, explicit = false) {
    return claimView(input, explicit) !== null;
  }

  /** Save an observed result without allowing a late app report to overwrite a page connection. */
  function reportOpen(input, outcome, epoch = null) {
    if (!openOutcomes.has(outcome)) throw new TypeError('Unknown observer presentation report.');
    if (epoch !== null && (!Number.isSafeInteger(epoch) || epoch < 1)) {
      throw new TypeError('Invalid observer presentation generation.');
    }
    const result = db.prepare(`
      UPDATE sessions SET presentation = ?
      WHERE key = ? AND presentation NOT IN ('new', 'stopped', 'connected')
        AND (? IS NULL OR viewer_epoch = ?)
    `).run(outcome, sessionKey(input), epoch, epoch);
    return Boolean(result.changes);
  }

  function writeTask(key, task, now, exists) {
    if (!exists && countTasks.get(key).count >= taskLimit) {
      throw new RangeError('Observer session task limit reached.');
    }
    upsertTask.run(key, task.id, JSON.stringify(task), now);
  }

  /** Record one explicitly reported milestone for an enabled session. */
  function record(input) {
    const key = sessionKey(input);
    return transaction(db, () => {
      if (!findSession.get(key)?.observing) return false;
      if (!validId(input.taskId)) throw new TypeError('Invalid observer task id.');
      const row = findTask.get(key, input.taskId);
      const previous = row && JSON.parse(row.display_json);
      if (previous?.status === 'queued') return false;
      const task = taskSummary(input, previous);
      if (JSON.stringify(task) === row?.display_json) return false;
      const now = Date.now();
      writeTask(key, task, now, Boolean(row));
      expireEvents.run(key, now - eventLifetime);
      bump.run(now, key);
      return true;
    });
  }

  function displayReceipt({ role, agent_key, turn_key, event, tool, received_at }) {
    return {
      role, event, tool, at: iso(received_at),
      ...(agent_key ? { agentKey: agent_key } : {}),
      ...(turn_key ? { turnKey: turn_key } : {}),
    };
  }

  /** Return one consistent projection revision or null for a session never registered here. */
  function snapshot(input, { withTimeline = false } = {}) {
    const key = sessionKey(input);
    return transaction(db, () => {
      const row = findSession.get(key);
      if (!row) return null;
      const tasks = db.prepare(`
        SELECT display_json, updated_at FROM tasks WHERE session_key = ?
        ORDER BY updated_at DESC, id
      `).all(key).map((task) => ({ ...JSON.parse(task.display_json), updatedAt: iso(task.updated_at) }));
      const activity = db.prepare(`
        SELECT role, agent_key, turn_key, event, tool, received_at FROM activity WHERE session_key = ?
        ORDER BY received_at DESC, id DESC LIMIT ?
      `).all(key, recentEventLimit).map(displayReceipt);
      // Tool traffic must not crowd paired lifecycle receipts out of the display window.
      const lifecycle = withTimeline ? db.prepare(`
        SELECT role, agent_key, turn_key, event, tool, received_at FROM activity WHERE session_key = ?
          AND event IN ('SessionStart', 'SessionEnd', 'UserPromptSubmit', 'Stop',
            'Interrupt', 'SubagentStart', 'SubagentStop')
        ORDER BY received_at DESC, id DESC LIMIT ?
      `).all(key, recentEventLimit + 1) : [];
      return {
        projectName: row.project_name, sessionName: row.session_name, updatedAt: iso(row.updated_at),
        hooks: activity.length > 0, tasks, activity, revision: row.revision,
        ...(withTimeline && {
          lifecycle: lifecycle.slice(0, recentEventLimit).map(displayReceipt),
          lifecycleLimited: lifecycle.length > recentEventLimit,
        }),
      };
    }, false);
  }

  /** Record only an allowlisted observation bound to the exact registered session and workspace. */
  function event(raw) {
    if (!object(raw) || !events.has(raw.hook_event_name)) return false;
    let key;
    try {
      key = sessionKey({ projectRoot: raw.cwd, sessionId: raw.session_id });
    } catch {
      return false;
    }
    const name = raw.hook_event_name;
    const childEvent = name === 'SubagentStart' || name === 'SubagentStop';
    const agentId = validId(raw.agent_id) ? raw.agent_id : null;
    if (childEvent && !agentId) return false;
    const toolEvent = isToolEvent(name);
    const tool = toolEvent ? (tools.has(raw.tool_name) ? raw.tool_name : '工具调用') : '';
    // Tool hooks can omit the executor, even when their session id is known.
    const role = agentId ? '子 Agent' : (toolEvent ? '未知 Agent' : '主 Agent');
    const agentKey = agentId ? digest([key, 'agent', agentId]) : null;
    const turnKey = validId(raw.turn_id) ? digest([key, 'turn', raw.turn_id]) : null;
    const fingerprint = eventFingerprint(raw, name, agentId);
    // Avoid competing for the write lock on every event from unrelated sessions.
    if (!findSession.get(key)?.observing) return false;
    return transaction(db, () => {
      if (!findSession.get(key)?.observing) return false;
      const now = Date.now();
      const activity = addActivity.run(key, fingerprint, role, agentKey, turnKey, name, tool, now);
      if (!activity.changes) return false;
      expireEvents.run(key, now - eventLifetime);
      trimEvents.run(key, key, eventLimit);
      if (name === 'SessionEnd' && !agentId) {
        // A clean session end stops capture. A deliberate later registration resumes it.
        db.prepare(`
          UPDATE sessions SET observing = 0, updated_at = ?, revision = revision + 1 WHERE key = ?
        `).run(now, key);
      } else {
        bump.run(now, key);
      }
      return true;
    });
  }

  return {
    register, unregister, record, snapshot, revision, event,
    presentation, claimView, claimOpen, reportOpen, viewerEpoch, invalidateView,
    close: () => db.close(),
  };
}
