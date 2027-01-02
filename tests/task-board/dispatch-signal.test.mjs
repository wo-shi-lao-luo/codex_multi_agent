/** Exercise dispatch delivery through native-shaped stdin and a real, isolated Board. */
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { sessionLocation } from '../../packages/task-board/src/domain/session.mjs';
import {
  clearDispatchArm,
  writeDispatchArm,
} from '../../packages/task-board/src/observer/dispatch-signal.mjs';
import { openStore } from '../../packages/task-board/src/observer/store.mjs';
import { initializeBoard } from '../../packages/task-board/src/storage/index.mjs';

const hook = fileURLToPath(new URL('../../packages/task-board/src/observer/hook.mjs', import.meta.url));
const fixtures = fileURLToPath(new URL('../../_work/task-board/test-fixtures/', import.meta.url));

function fixture(t) {
  fs.mkdirSync(fixtures, { recursive: true });
  const root = fs.mkdtempSync(path.join(fixtures, 'dispatch-signal-'));
  const projectRoot = path.join(root, 'checkout');
  const home = path.join(root, 'observer');
  const config = path.join(root, 'config.json');
  const leadToken = 'fixture-credential';
  const leadTokenHash = createHash('sha256').update(leadToken).digest('hex');
  fs.mkdirSync(projectRoot);
  const profile = { hostId: 'host', mainSessionId: 'native-main', projectId: 'project',
    projectName: 'Fixture', sessionName: 'Dispatch' };
  const binding = { projectRoot, ...sessionLocation(profile) };
  const board = initializeBoard({ ...binding, sessionProfile: profile, leadId: 'lead', leadTokenHash });
  const store = openStore(home);
  const identity = { projectRoot, sessionId: profile.mainSessionId, turnId: 'main-turn' };
  t.after(() => {
    store.close();
    board.close();
    fs.rmSync(root, { recursive: true, force: true });
  });
  const registration = { ...identity, projectName: profile.projectName,
    sessionName: profile.sessionName, taskId: 'fixture-task', title: 'Fixture task' };
  store.register(registration);
  fs.writeFileSync(config, JSON.stringify({
    schema: 1, enabled: true, home, presentation: 'manual', dispatchSignals: true,
  }));
  const arm = (allowStop = true) => {
    const { boardId, generation, boardRevision } = board.metadata();
    return writeDispatchArm(home, {
      ...identity, ...binding, boardId, generation, boardRevision, agentIds: ['known-child'], allowStop,
    });
  };
  const event = (name, extra = {}) => {
    const eventData = { hook_event_name: name, cwd: projectRoot, session_id: identity.sessionId,
      turn_id: identity.turnId, stop_hook_active: false, permission_mode: 'default', ...extra };
    const result = spawnSync(process.execPath, [hook, config], {
      input: JSON.stringify(eventData), encoding: 'utf8', timeout: 5_000,
    });
    assert.ifError(result.error);
    assert.equal(result.status, 0, result.stderr);
    return result.stdout ? JSON.parse(result.stdout) : null;
  };
  const childStop = (extra) => event('SubagentStop', {
    agent_id: 'known-child', turn_id: 'native-child-turn', ...extra,
  });
  return { arm, event, childStop, store, registration, board, leadToken,
    disarm: () => clearDispatchArm(home, identity) };
}

test('known child stop wakes only the armed parent turn and never changes Board state', (t) => {
  const { arm, event, childStop, board } = fixture(t);
  const before = board.snapshot();
  assert.equal(arm().armed, true);
  assert.equal(event('Stop'), null);
  assert.equal(childStop({ agent_id: 'unknown-child' }), null);
  assert.equal(event('PostToolUse'), null);
  assert.equal(childStop(), null);
  assert.equal(event('Stop', { turn_id: 'native-child-turn' }), null);
  assert.equal(event('PostToolUse', { session_id: 'other-main' }), null);
  assert.equal(event('PostToolUse', { agent_id: 'known-child' }), null);
  assert.equal(event('PostToolUse', { turn_id: 'other-turn' }), null);
  const output = event('PostToolUse');
  assert.equal(output.hookSpecificOutput.hookEventName, 'PostToolUse');
  assert.match(output.hookSpecificOutput.additionalContext, /^Team Board scheduling signal:/);
  assert.equal(event('PostToolUse'), null);
  assert.equal(event('Stop', { permission_mode: 'plan' }), null);
  assert.equal(event('Stop', { stop_hook_active: true }), null);
  assert.equal(event('Stop').decision, 'block');
  assert.equal(arm().armed, true);
  assert.equal(event('Stop'), null);
  assert.deepEqual(board.snapshot(), before);
});

test('Stop fallback delivers once when the main turn had no tool hook', (t) => {
  const { arm, event, childStop } = fixture(t);
  assert.equal(arm().armed, true);
  assert.equal(childStop(), null);
  assert.equal(event('Stop').decision, 'block');
  assert.equal(event('PostToolUse'), null);
  assert.equal(event('Stop'), null);
});

test('advisory-only arm emits context while Stop stays inert', (t) => {
  const { arm, event, childStop } = fixture(t);
  assert.equal(arm(false).armed, true);
  assert.equal(childStop(), null);
  assert.equal(event('Stop'), null);
  assert.equal(event('PostToolUse').hookSpecificOutput.hookEventName, 'PostToolUse');
});

test('interrupt, disarm, session end and Observer opt-out suppress dispatch', async (t) => {
  for (const scenario of ['Interrupt', 'disarm', 'SessionEnd', 'Observer opt-out']) {
    await t.test(scenario, (variant) => {
      const { arm, event, childStop, disarm, store, registration } = fixture(variant);
      assert.equal(arm().armed, true);
      assert.equal(childStop(), null);
      if (scenario === 'disarm') assert.deepEqual(disarm(), { armed: false, changed: true });
      else if (scenario === 'Observer opt-out') store.unregister(registration);
      else assert.equal(event(scenario), null);
      assert.equal(event('PostToolUse'), null);
      assert.equal(event('Stop'), null);
      if (scenario !== 'Observer opt-out') assert.equal(arm().armed, false);
    });
  }
});

test('a real subsequent Board operation invalidates the armed revision', (t) => {
  const { arm, event, childStop, board, leadToken } = fixture(t);
  assert.equal(arm().armed, true);
  assert.equal(childStop(), null);
  const before = board.metadata();
  const request = { operationId: 'fixture-rename', actorId: 'lead', leadToken,
    generation: before.generation, expectedLabelRevision: 0,
    projectName: 'Fixture', sessionName: 'Renamed' };
  board.syncSession({
    request,
    requestHash: createHash('sha256').update(JSON.stringify(request)).digest('hex'),
  });
  assert.ok(board.metadata().boardRevision > before.boardRevision);
  assert.equal(event('PostToolUse'), null);
  assert.equal(event('Stop'), null);
  // Re-arming a fresh revision must not replay the earlier completion.
  assert.equal(arm().armed, true);
  assert.equal(event('PostToolUse'), null);
  childStop();
  assert.ok(event('PostToolUse')?.hookSpecificOutput);
});

// A renewal must consume a new child stop, even within the same native turn.
test('renewal cannot revive a stop received before expiry', t => {
  const { arm, childStop, event } = fixture(t);
  arm();
  childStop();
  const future = Date.now() + 11 * 60 * 1000;
  const clock = t.mock.method(Date, 'now', () => future);
  try { assert.equal(arm().armed, true); } finally { clock.mock.restore(); }
  assert.equal(event('Stop'), null);
  assert.equal(event('PostToolUse'), null);
  childStop();
  assert.ok(event('PostToolUse')?.hookSpecificOutput);
});

test('an expired arm cannot be promoted by a later native child stop', (t) => {
  const { arm, event, childStop } = fixture(t);
  const earlier = Date.now() - 11 * 60 * 1000;
  const historicalClock = t.mock.method(Date, 'now', () => earlier);
  try {
    assert.equal(arm().armed, true);
  } finally {
    historicalClock.mock.restore();
  }
  assert.equal(childStop(), null);
  assert.equal(event('PostToolUse'), null);
  assert.equal(event('Stop'), null);
});
