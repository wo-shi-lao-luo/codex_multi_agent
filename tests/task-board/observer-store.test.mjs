/** Exercise the isolated observer store and command hook with real SQLite and native stdin. */
import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { fileURLToPath } from 'node:url';
import test from 'node:test';
import { openStore } from '../../packages/task-board/src/observer/store.mjs';

const hook = fileURLToPath(new URL('../../packages/task-board/src/observer/hook.mjs', import.meta.url));
const storeModule = new URL('../../packages/task-board/src/observer/store.mjs', import.meta.url);
const fixtures = fileURLToPath(new URL('../../_work/task-board/test-fixtures/', import.meta.url));
const day = 24 * 60 * 60 * 1_000;

/** Allocate a new disposable workspace and private store; release every connection before removal. */
function fixture(t, { open = true } = {}) {
  fs.mkdirSync(fixtures, { recursive: true });
  const root = fs.mkdtempSync(path.join(fixtures, 'observer-'));
  const home = path.join(root, 'observer');
  const projectRoot = path.join(root, 'checkout');
  const otherProject = path.join(root, 'other-checkout');
  fs.mkdirSync(projectRoot);
  fs.mkdirSync(otherProject);
  const database = path.join(home, 'observer-v1.sqlite');
  const store = open ? openStore(home) : null;
  t.after(() => {
    store?.close();
    fs.rmSync(root, { recursive: true, force: true });
  });
  const registration = {
    projectRoot, sessionId: 'session-a', projectName: '项目', sessionName: '工作',
    taskId: 'repair', title: '修复运费计算',
  };
  const hookEvent = {
    cwd: projectRoot, session_id: registration.sessionId, hook_event_name: 'PreToolUse',
    turn_id: 'turn-1', tool_use_id: 'call-1', tool_name: 'Bash',
  };
  return { root, home, database, store, registration, hookEvent, otherProject };
}

/** Run the hook as Codex does, passing the configuration path separately from stdin. */
function runHook(configPath, input) {
  return spawnSync(process.execPath, [hook, configPath], {
    input, encoding: 'utf-8', timeout: 5_000,
  });
}

test('registration preserves task results while syncing labels and enabling cross-process reads', (t) => {
  const { store, home, registration } = fixture(t);
  assert.equal(store.snapshot(registration), null);
  assert.equal(store.revision(registration), 0);
  assert.equal(store.record({ ...registration, status: 'done' }), false);
  assert.equal(store.register(registration), true);
  assert.equal(store.record({
    ...registration, status: 'manual', progress: '定向测试通过',
    manual: { start: '打开订单', action: '选择优惠券', expected: '显示运费', pending: '人工复核' },
    refs: [{ label: '测试摘要', preview: '预期金额匹配', path: 'private-file.txt' }],
    forbiddenField: 'unsupported',
  }), true);
  const first = store.snapshot(registration);
  assert.equal(first.hooks, false);
  assert.equal(first.tasks[0].status, 'manual');
  assert.equal(first.tasks[0].manual.expected, '显示运费');
  assert.deepEqual(first.tasks[0].refs, [{ label: '测试摘要', preview: '预期金额匹配' }]);
  assert.equal('forbiddenField' in first.tasks[0], false);

  const reopened = openStore(home);
  try {
    reopened.register({ ...registration, projectName: '改名后的项目', sessionName: '另一名称' });
    const latest = reopened.snapshot(registration);
    assert.equal(latest.projectName, '改名后的项目');
    assert.equal(latest.sessionName, '另一名称');
    assert.notEqual(latest.revision, first.revision);
    assert.equal(reopened.revision(registration), latest.revision);
    assert.deepEqual(latest.tasks, first.tasks);
    assert.deepEqual(store.snapshot(registration), latest);
  } finally {
    reopened.close();
  }
});

test('observations require exact registered worktree and session, including distinct checkouts', (t) => {
  const { store, registration, hookEvent, otherProject } = fixture(t);
  store.register(registration);
  assert.equal(store.event({ ...hookEvent, cwd: otherProject }), false);
  assert.equal(store.event({ ...hookEvent, session_id: 'session-other' }), false);
  assert.equal(store.snapshot({ ...registration, projectRoot: otherProject }), null);
  assert.equal(store.snapshot({ ...registration, sessionId: 'session-other' }), null);
  assert.equal(store.snapshot(registration).hooks, false);

  const other = { ...registration, projectRoot: otherProject };
  store.register(other);
  assert.equal(store.event({ ...hookEvent, cwd: otherProject }), true);
  assert.equal(store.snapshot(other).activity.length, 1);
  assert.equal(store.snapshot(registration).activity.length, 0);
});

test('duplicate and out-of-order events preserve task outcomes and redact native payloads', (t) => {
  const { store, registration, hookEvent } = fixture(t);
  store.register(registration);
  store.record({ ...registration, status: 'blocked', progress: '测试实际失败' });
  const denied = ['raw-search-secret', 'prompt-secret', 'private-token', 'agent-private-b'];
  const done = {
    ...hookEvent, hook_event_name: 'SubagentStop', agent_id: denied[3],
    agent_type: denied[0], last_assistant_message: denied[1], transcript_path: denied[2],
  };
  // Background Hooks can deliver the Stop receipt before its corresponding Start.
  assert.equal(store.event(done), true);
  const first = store.snapshot(registration);
  assert.equal(store.event(done), false);
  assert.equal(store.snapshot(registration).revision, first.revision);
  assert.equal(store.event({ ...done, hook_event_name: 'SubagentStart' }), true);
  assert.equal(store.event({ ...done, hook_event_name: 'SubagentStart', agent_id: 'child-2' }), true);
  assert.equal(store.event({
    ...hookEvent, hook_event_name: 'PostToolUse', tool_name: `mcp__${denied[0]}`,
    tool_input: { command: denied[2] }, tool_response: denied[1],
  }), true);
  assert.equal(store.event({ ...hookEvent, hook_event_name: 'Unsupported' }), false);
  const snapshot = store.snapshot(registration);
  assert.equal(snapshot.tasks[0].status, 'blocked');
  assert.equal(snapshot.tasks[0].progress, '测试实际失败');
  assert.equal(snapshot.activity.length, 4);
  const [tool, secondChild, start, stop] = snapshot.activity;
  assert.equal(tool.role, '未知 Agent');
  assert.equal(tool.tool, '工具调用');
  assert.equal(start.role, '子 Agent');
  assert.equal(start.agentKey, stop.agentKey);
  assert.equal(start.turnKey, stop.turnKey);
  assert.notEqual(start.agentKey, secondChild.agentKey);
  for (const secret of denied) assert.equal(JSON.stringify(snapshot).includes(secret), false);
});

test('opt-out and session end stop new activity and leave prior summaries readable', (t) => {
  const { store, registration, hookEvent } = fixture(t);
  store.register(registration);
  store.event(hookEvent);
  store.unregister(registration);
  assert.equal(store.presentation(registration), 'stopped');
  assert.equal(store.event({ ...hookEvent, tool_use_id: 'later-event' }), false);
  assert.equal(store.record({ ...registration, status: 'done' }), false);
  assert.equal(store.snapshot(registration).activity.length, 1);
  assert.equal(store.snapshot(registration).tasks[0].status, 'running');

  assert.equal(store.register(registration), false);
  assert.equal(store.event({ ...hookEvent, tool_use_id: 'later-event' }), false);
  assert.equal(store.register({ ...registration, resume: true }), true);
  store.event({ ...hookEvent, hook_event_name: 'SessionEnd' });
  assert.equal(store.event({ ...hookEvent, tool_use_id: 'after-exit' }), false);
  assert.equal(store.snapshot(registration).activity[0].event, 'SessionEnd');
});

test('stop before first registration persists across connections until explicitly resumed', (t) => {
  const { store, home, registration, hookEvent } = fixture(t);
  store.unregister(registration);
  assert.equal(store.presentation(registration), 'stopped');
  assert.equal(store.snapshot(registration), null);

  const reopened = openStore(home);
  try {
    assert.equal(reopened.register(registration), false);
    assert.equal(reopened.event(hookEvent), false);
    assert.equal(reopened.claimView(registration, true), null);
    assert.equal(reopened.register({ ...registration, resume: true }), true);
    assert.equal(reopened.presentation(registration), 'new');
    assert.equal(reopened.event(hookEvent), true);
  } finally {
    reopened.close();
  }
});

test('purging 30-day inactive summaries keeps the independent opt-out until explicit resume', (t) => {
  const { store, registration, hookEvent } = fixture(t);
  const timestamp = Date.parse('2026-01-01T00:00:00Z');
  const clock = t.mock.method(Date, 'now', () => timestamp);
  store.register(registration);
  store.event(hookEvent);
  const originalEpoch = store.claimView(registration);
  store.unregister(registration);
  clock.mock.mockImplementation(() => timestamp + 31 * day);
  store.register({ ...registration, sessionId: 'session-maintenance' });

  assert.equal(store.snapshot(registration), null);
  assert.equal(store.presentation(registration), 'stopped');
  assert.equal(store.register(registration), false);
  assert.equal(store.event(hookEvent), false);
  assert.equal(store.register({ ...registration, resume: true }), true);
  assert.ok(store.claimView(registration) > originalEpoch);
});

test('a legacy-owned task can register observation without seeding a second task card', (t) => {
  const { store, registration, hookEvent } = fixture(t);
  const { taskId, title, ...session } = registration;
  assert.equal(store.register(session, { seed: false }), true);
  assert.equal(store.event(hookEvent), true);
  assert.deepEqual(store.snapshot(session).tasks, []);

  assert.equal(store.record({ ...session, taskId, title, status: 'verify' }), true);
  assert.equal(store.snapshot(session).tasks[0].status, 'verify');
});

test('opening a version 1 observer upgrades existing stops without changing task data', (t) => {
  const { home, database, registration } = fixture(t, { open: false });
  const original = openStore(home);
  let tasks;
  try {
    original.register(registration);
    original.record({ ...registration, status: 'manual', progress: '等人工复核' });
    original.unregister(registration);
    tasks = original.snapshot(registration).tasks;
  } finally {
    original.close();
  }

  // Version 1 encoded a stop only in the existing session row.
  const older = new DatabaseSync(database);
  try {
    older.exec('DROP TABLE opt_outs; PRAGMA user_version = 1');
  } finally {
    older.close();
  }
  assert.throws(() => openStore(home, { existingOnly: true }), /Unsupported observer database/);

  const upgraded = openStore(home);
  try {
    assert.equal(upgraded.presentation(registration), 'stopped');
    assert.equal(upgraded.register(registration), false);
    assert.deepEqual(upgraded.snapshot(registration).tasks, tasks);
    assert.equal(upgraded.register({ ...registration, resume: true }), true);
    assert.deepEqual(upgraded.snapshot(registration).tasks, tasks);
  } finally {
    upgraded.close();
  }
});

test('independent processes claim auto-open once and late reports cannot downgrade a connection', async (t) => {
  const { store, home, registration } = fixture(t);
  assert.equal(store.presentation(registration), 'missing');
  store.register(registration);
  const script = `
    import { openStore } from ${JSON.stringify(storeModule.href)};
    const connection = openStore(${JSON.stringify(home)});
    console.log(connection.claimOpen(${JSON.stringify(registration)}));
    connection.close();
  `;
  const results = await Promise.all(Array.from({ length: 3 }, () => new Promise((resolve, reject) => {
    const child = spawn(process.execPath, ['--input-type=module', '-e', script], {
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    let output = '';
    let errors = '';
    child.stdout.on('data', (chunk) => { output += chunk; });
    child.stderr.on('data', (chunk) => { errors += chunk; });
    child.on('error', reject);
    child.on('close', (code) => {
      if (code !== 0) reject(new Error(errors));
      else resolve(output.trim());
    });
  })));
  assert.deepEqual(results.sort(), ['false', 'false', 'true']);
  const epoch = store.viewerEpoch(registration);
  assert.ok(epoch > 0);
  assert.equal(store.presentation(registration), 'requested');
  assert.equal(store.reportOpen(registration, 'queued', epoch), true);
  assert.equal(store.reportOpen(registration, 'connected', epoch), true);
  assert.equal(store.reportOpen(registration, 'failed'), false);
  assert.equal(store.presentation(registration), 'connected');
  assert.equal(store.claimOpen(registration, false), false);
  const reopened = store.claimView(registration, true);
  assert.ok(reopened > epoch);
  assert.equal(store.reportOpen(registration, 'connected', epoch), false);
  assert.equal(store.presentation(registration), 'requested');
  assert.equal(store.invalidateView(registration), true);
  assert.ok(store.viewerEpoch(registration) > reopened);
  assert.equal(store.reportOpen(registration, 'connected', reopened), false);
  store.unregister(registration);
  assert.equal(store.claimOpen(registration, true), false);
  assert.equal(store.reportOpen(registration, 'opened'), false);
  assert.equal(store.register({ ...registration, resume: true }), true);
  assert.equal(store.claimOpen(registration), true);
});

test('retention expires idle activity and keeps viewer generations nonrepeating after cleanup', (t) => {
  const { store, registration, hookEvent } = fixture(t);
  const timestamp = Date.parse('2026-01-01T00:00:00Z');
  const clock = t.mock.method(Date, 'now', () => timestamp);
  store.register(registration);
  store.event(hookEvent);
  const oldRevision = store.revision(registration);
  const oldEpoch = store.claimView(registration);

  clock.mock.mockImplementation(() => timestamp + 8 * day);
  store.register({ ...registration, sessionId: 'session-later' });
  const history = store.snapshot(registration);
  assert.equal(history.activity.length, 0);
  assert.equal(history.tasks.length, 1);
  assert.ok(history.revision > oldRevision);

  clock.mock.mockImplementation(() => timestamp + 31 * day);
  store.register({ ...registration, sessionId: 'session-cleanup' });
  assert.equal(store.snapshot(registration), null);
  store.register(registration);
  assert.ok(store.claimView(registration) > oldEpoch);
  assert.equal(store.reportOpen(registration, 'connected', oldEpoch), false);
});

test('retention expires observations by age and caps event counts without purging recent tasks', (t) => {
  const { store, database, registration, hookEvent } = fixture(t);
  const timestamp = Date.parse('2026-01-01T00:00:00Z');
  const clock = t.mock.method(Date, 'now', () => timestamp);
  store.register(registration);
  store.event(hookEvent);
  clock.mock.mockImplementation(() => timestamp + 8 * day);
  for (let index = 0; index < 5_001; index++) {
    store.event({ ...hookEvent, tool_use_id: `bulk-${index}` });
  }
  const check = new DatabaseSync(database, { readOnly: true });
  try {
    assert.equal(check.prepare('SELECT count(*) AS n FROM activity').get().n, 5_000);
    assert.equal(
      check.prepare('SELECT min(received_at) AS first FROM activity').get().first,
      timestamp + 8 * day,
    );
  } finally {
    check.close();
  }
  assert.equal(store.snapshot(registration).activity.length, 100);
  assert.equal(store.snapshot(registration).tasks.length, 1);
  clock.mock.mockImplementation(() => timestamp + 39 * day);
  store.register({ ...registration, sessionId: 'session-next' });
  assert.equal(store.snapshot(registration), null);
});

test('unknown database schema fails without upgrading or replacing existing contents', (t) => {
  const { home, database } = fixture(t, { open: false });
  fs.mkdirSync(home);
  const foreign = new DatabaseSync(database);
  foreign.exec('PRAGMA user_version = 91; CREATE TABLE keep(value TEXT); INSERT INTO keep VALUES (\'retained\');');
  foreign.close();
  const composed = fs.readFileSync(database);
  assert.throws(() => openStore(home), /Unsupported observer database/);
  assert.deepEqual(fs.readFileSync(database), composed);
  assert.equal(fs.existsSync(`${database}-wal`), false);
});

test('command hook fails quietly and creates no store before explicit registration', (t) => {
  const { home, root, hookEvent } = fixture(t, { open: false });
  const configPath = path.join(root, 'observer-config.json');
  fs.writeFileSync(configPath, JSON.stringify({ schema: 1, enabled: true, presentation: 'auto', home }));
  for (const input of [JSON.stringify(hookEvent), '{broken', ' '.repeat(1024 * 1024 + 1)]) {
    const result = runHook(configPath, input);
    assert.equal(result.status, 0);
    assert.equal(result.stdout, '');
    assert.equal(result.stderr, '');
    assert.equal(fs.existsSync(home), false);
  }
});

test('command hook persists an allowed receipt and skips new data when the opt-in is disabled', (t) => {
  const { store, home, root, registration, hookEvent } = fixture(t);
  const configPath = path.join(root, 'observer-config.json');
  const config = { schema: 1, enabled: true, presentation: 'auto', home };
  fs.writeFileSync(configPath, JSON.stringify(config));
  store.register(registration);
  const observed = runHook(configPath, JSON.stringify(hookEvent));
  assert.equal(observed.status, 0);
  assert.equal(observed.stdout, '');
  assert.equal(observed.stderr, '');
  assert.equal(store.snapshot(registration).activity[0].tool, 'Bash');
  fs.writeFileSync(configPath, JSON.stringify({ ...config, enabled: false }));
  const disabled = runHook(configPath, JSON.stringify({ ...hookEvent, tool_use_id: 'another-tool' }));
  assert.equal(disabled.status, 0);
  assert.equal(disabled.stdout, '');
  assert.equal(disabled.stderr, '');
  assert.equal(store.snapshot(registration).activity.length, 1);
});
