/** Exercise native-shaped lifecycle receipts and the observer's read-only display boundary. */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { createObserver } from '../../packages/task-board/src/observer/controller.mjs';
import { openStore } from '../../packages/task-board/src/observer/store.mjs';
import { projectTimeline } from '../../packages/task-board/src/observer/view.mjs';

const base = Date.parse('2027-01-02T00:00:00Z');
const utc = (offset) => new Date(base + offset).toISOString();
const receipt = (event, offset, agentKey, turnKey) => ({
  event, at: utc(offset), agentKey, turnKey,
});

test('measures overlapping lifecycle receipts once, even when three executors overlap', () => {
  const timeline = projectTimeline([
    receipt('UserPromptSubmit', 0, undefined, 'main'),
    receipt('SubagentStart', 1000, 'worker-one', 'main'),
    receipt('SubagentStart', 2000, 'worker-two', 'main'),
    receipt('SubagentStop', 5000, 'worker-two', 'child-b-turn'),
    receipt('SubagentStop', 6000, 'worker-one', 'child-a-turn'),
    receipt('Stop', 10000, undefined, 'main'),
  ].reverse());

  assert.deepEqual(timeline.windows.map(row => [row.actor, row.startedAt, row.endedAt]), [
    ['主 Agent', utc(0), utc(10000)],
    ['子 Agent 1', utc(1000), utc(6000)],
    ['子 Agent 2', utc(2000), utc(5000)],
  ]);
  assert.equal(timeline.overlapMs, 5000);
  assert.equal(timeline.gaps, 0);
});

test('a truncated history, missing receipt, or session boundary never produces duration', () => {
  const timeline = projectTimeline([
    receipt('SubagentStop', 1000, 'late-worker', 'known-turn'),
    receipt('SubagentStart', 2000, 'late-worker', 'known-turn'),
    receipt('SubagentStart', 3000, 'worker-one', 'old-session'),
    receipt('SessionEnd', 4000),
    receipt('SessionStart', 5000),
    receipt('SubagentStop', 6000, 'worker-one', 'new-session'),
    receipt('SubagentStart', 7000, 'currently-open', 'new-session'),
  ].reverse(), true);

  assert.equal(timeline.overlapMs, null);
  assert.equal(timeline.limited, true);
  assert.equal(timeline.gaps, 5);
  assert.equal(timeline.windows[0].status, 'open');
  assert.ok(timeline.windows.every(row => !row.startedAt || !row.endedAt));
});

test('interruption closes its known turn but a tool call never supplies a missing end', () => {
  const timeline = projectTimeline([
    receipt('UserPromptSubmit', 0, undefined, 'first'),
    receipt('PreToolUse', 500, 'unknown-worker'),
    receipt('Interrupt', 1000, undefined, 'first'),
    receipt('UserPromptSubmit', 2000, undefined, 'second'),
    receipt('PostToolUse', 3000),
  ].reverse());

  assert.equal(timeline.overlapMs, null);
  assert.equal(timeline.windows[0].endedAt, null);
  assert.equal(timeline.windows[1].status, 'interrupted');
  assert.equal(timeline.windows[1].endedAt, utc(1000));
});

test('projects lifecycle evidence through HTTP without private identifiers or tool inputs', async t => {
  const projectRoot = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'board-timeline-')));
  const configPath = path.join(projectRoot, 'settings.json');
  const home = path.join(projectRoot, 'observer');
  fs.writeFileSync(configPath, JSON.stringify({ schema: 1, enabled: true, presentation: 'auto', home }));
  const observer = createObserver(configPath, projectRoot);
  t.after(() => {
    observer.close();
    fs.rmSync(projectRoot, { recursive: true, force: true });
  });
  const sessionId = 'private-session-id';
  const binding = {
    projectRoot, sessionId, projectName: '演示项目', sessionName: '开发',
    execution: true, child: false, existing: false, coordinated: false,
    taskId: 'assigned-task', title: '核对保存回执',
  };
  const view = await observer.call('ensure_view', binding, sessionId);
  const store = openStore(home, { existingOnly: true });
  try {
    function record(event, invocation = 'private-invocation-id') {
      return store.event({
        cwd: projectRoot, session_id: sessionId, agent_id: 'private-agent-id',
        turn_id: 'private-turn-id', hook_event_name: event, tool_name: 'exec_command',
        tool_use_id: invocation, tool_input: { command: 'private-command' },
        tool_response: 'private-tool-output',
      });
    }
    assert.equal(record('SubagentStart'), true);
    assert.equal(record('SubagentStop'), true);
    // A busy tool stream cannot displace the lifecycle pair from the displayed interval.
    for (let index = 0; index < 105; index++) {
      assert.equal(record('PreToolUse', 'private-invocation-' + index), true);
    }
    assert.equal(record('PostToolUseFailure'), true);
  } finally {
    store.close();
  }

  const response = await fetch(view.url + 'snapshot');
  assert.equal(response.status, 200);
  const body = await response.text();
  assert.doesNotMatch(body, /private-|agentKey|turnKey|exec_command|"lifecycle"/);
  const snapshot = JSON.parse(body);
  assert.equal(snapshot.tasks[0].title, '核对保存回执');
  assert.equal(snapshot.timeline.windows[0].actor, '子 Agent 1');
  assert.equal(snapshot.timeline.windows[0].status, 'ended');
  assert.equal(snapshot.activity[0].event, 'PostToolUseFailure');
  const rejected = await fetch(view.url + 'snapshot', { method: 'POST' });
  assert.equal(rejected.status, 404);
});
