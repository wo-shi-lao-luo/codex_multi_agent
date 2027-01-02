/** Test authenticated signal commands through the CLI, isolated Board and private mailbox. */
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdir, mkdtemp, readdir, readFile, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import test from 'node:test';
import { sessionLocation } from '../../packages/task-board/src/domain/session.mjs';
import { dispatchSignal } from '../../packages/task-board/src/observer/dispatch-signal.mjs';
import { assertRedacted, invoke, secret, sourcePath } from './helpers.mjs';

const role = 'team-tester';
const goalId = 'signal-goal';
const agentId = 'native-child';
const workerId = 'fixture-worker';
const evidenceRefs = ['fixture/native-observation'];
const session = {
  hostId: 'fixture-native-host', mainSessionId: 'native-parent', projectId: 'fixture-project',
  projectName: 'Signal fixture', sessionName: 'Signal fixture',
};

/** Make a separate observer profile and a bound Board with one running and one ready package. */
async function fixture(t) {
  const fixtures = sourcePath('_work/task-board/test-fixtures');
  await mkdir(fixtures, { recursive: true });
  const root = await mkdtemp(join(fixtures, 'signal-cli-'));
  t.after(() => rm(root, { recursive: true, force: true, maxRetries: 3 }));

  const project = join(root, 'project');
  const env = { CODEX_HOME: join(root, 'codex'), AGENTS_HOME: join(root, 'agents') };
  const homeIdentity = process.platform === 'win32' ? env.CODEX_HOME.toUpperCase() : env.CODEX_HOME;
  const digest = createHash('sha256').update(homeIdentity).digest('hex');
  const observer = join(env.AGENTS_HOME, 'codex-multi-agent', 'observer', 'v1', digest);
  const observerConfig = join(observer, 'config.json');
  const home = join(observer, 'data');
  const mailbox = join(home, 'dispatch-v1');
  const setConfig = fields => writeFile(observerConfig, JSON.stringify({
    schema: 1, home, enabled: true, presentation: 'manual', dispatchSignals: true, ...fields,
  }));
  await Promise.all([mkdir(project), mkdir(observer, { recursive: true })]);
  await setConfig();

  const { boardPath, sessionKey } = sessionLocation(session);
  const leadToken = secret();
  const workerToken = secret();
  const claimToken = secret();
  let generation;
  let sequence = 0;
  const raw = (operation, fields = {}, key = sessionKey) => invoke(project, boardPath, operation, {
    operationId: 'signal-fixture-' + ++sequence, actorId: 'lead', leadToken, generation, ...fields,
  }, { env, sessionKey: key });
  async function ok(operation, fields) {
    const { code, reply } = await raw(operation, fields);
    assert.equal(code, 0, operation + ': ' + JSON.stringify(reply));
    return reply;
  }
  async function rejects(operation, fields, code, key) {
    const { reply } = await raw(operation, fields, key);
    assert.equal(reply.ok, false);
    assert.equal(reply.error.code, code);
  }
  generation = (await ok('initialize', { sessionProfile: session })).generation;
  await ok('orchestrate-start', {
    goalId, contractApproved: true,
    packages: ['a-running', 'b-ready'].map(id => ({
      kind: 'development',
      task: {
        id, title: id, outcome: 'Verify publication of a signal.',
        scope: { read: [], write: [] }, eligibleRoles: [role],
        sourceRefs: evidenceRefs, acceptanceRefs: evidenceRefs,
      },
    })),
  });
  const slots = [{ role }];
  const { result: preview } = await ok('orchestrate-status', { goalId, slots });
  const { result: dispatch } = await ok('orchestrate-next', {
    goalId, expectedRevision: preview.revision, slots, evidenceRefs,
  });
  assert.equal(dispatch.actions.length, 1);
  const [attempt] = dispatch.actions;
  assert.equal(attempt.taskId, 'a-running');
  const principal = { hostId: session.hostId, agentId, evidenceRefs };
  await ok('orchestrate-bind', {
    goalId, attemptId: attempt.attemptId, taskId: attempt.taskId, taskRevision: 2,
    approvalRevision: 2, status: 'known', workerId, hostId: session.hostId, role, evidenceRefs,
    capacityObservation: { available: true, evidenceRefs }, claimToken,
    worker: {
      id: workerId, hostId: session.hostId, role, mode: 'lead-proxy',
      capabilities: ['read'], principal, workerToken,
    },
  });
  return { ok, rejects, observerConfig, setConfig, project, mailbox, home, slots,
    credentials: [leadToken, workerToken, claimToken] };
}

test('only the exact Lead, revision, goal and native worker can arm an opted-in profile', async t => {
  const f = await fixture(t);
  const before = await f.ok('inspect');
  const input = {
    goalId, expectedRevision: before.boardRevision, turnId: 'turn-one',
    agentIds: [agentId], observerConfig: f.observerConfig,
  };
  await f.rejects('orchestrate-arm', { ...input, leadToken: secret() }, 'UNAUTHORIZED');
  await f.rejects('orchestrate-arm', { ...input, generation: 'stale' }, 'STALE_GENERATION');
  await f.rejects('orchestrate-arm', { ...input, expectedRevision: 0 }, 'CONFLICT');
  await f.rejects('orchestrate-arm', { ...input, agentIds: [workerId] }, 'CONFLICT');
  await f.rejects('orchestrate-arm', { ...input, goalId: 'other-goal' }, 'CONFLICT');
  await f.rejects('orchestrate-arm', input, 'SESSION_MISMATCH', 'a'.repeat(64));
  await f.rejects('orchestrate-arm', { ...input, allowStop: true }, 'CONFLICT');
  await f.rejects('orchestrate-arm',
    { ...input, observerConfig: join(f.project, 'spoof.json') }, 'INVALID_INPUT');
  await f.setConfig({ dispatchSignals: undefined });
  await f.rejects('orchestrate-arm', input, 'SERVICE_UNAVAILABLE');
  await f.setConfig({ home: join(f.project, 'outside-observer') });
  await f.rejects('orchestrate-arm', input, 'SERVICE_UNAVAILABLE');
  await assert.rejects(readdir(f.mailbox), { code: 'ENOENT' });
  await f.setConfig();

  const beforeStop = await f.ok('orchestrate-arm', input);
  assert.equal(beforeStop.result.armed, true);
  assertRedacted(beforeStop, f.credentials);
  const [armFile] = await readdir(f.mailbox);
  const arm = JSON.parse(await readFile(join(f.mailbox, armFile), 'utf8'));
  assert.equal(arm.allowStop, false);
  assertRedacted(arm, f.credentials);
  assert.deepEqual(await f.ok('inspect'), before);

  const armed = await f.ok('orchestrate-arm', {
    ...input, turnId: 'turn-two', allowStop: true, slots: f.slots,
  });
  assert.equal(armed.result.armed, true);
  const stale = await f.ok('orchestrate-disarm', {
    turnId: input.turnId, observerConfig: f.observerConfig,
  });
  assert.deepEqual(stale.result, { armed: false, changed: false });

  const event = {
    cwd: f.project, session_id: session.mainSessionId, stop_hook_active: false,
    permission_mode: 'default',
  };
  assert.equal(dispatchSignal(f.home, {
    ...event, hook_event_name: 'SubagentStop', agent_id: agentId,
  }), null);
  assert.equal(dispatchSignal(f.home, {
    ...event, hook_event_name: 'Stop', turn_id: 'turn-two',
  })?.decision, 'block');

  const disarmed = await f.ok('orchestrate-disarm', {
    turnId: 'turn-two', observerConfig: f.observerConfig,
  });
  assert.deepEqual(disarmed.result, { armed: false, changed: true });
  assert.deepEqual((await f.ok('orchestrate-arm', {
    ...input, turnId: 'turn-two',
  })).result, { armed: false, changed: false });
  assert.deepEqual(await f.ok('inspect'), before);

  // A stale arm cannot grant a Stop continuation, but the Lead can still revoke it.
  const third = await f.ok('orchestrate-arm', {
    ...input, turnId: 'turn-three', allowStop: true, slots: f.slots,
  });
  assert.equal(third.result.armed, true);
  await f.ok('add', {
    task: {
      id: 'other-board-work', title: 'Other work', outcome: 'Advance the Board revision.',
      scope: { read: [], write: [] }, eligibleRoles: [role],
      sourceRefs: evidenceRefs, acceptanceRefs: evidenceRefs,
    },
  });
  const advanced = await f.ok('inspect');
  assert.ok(advanced.boardRevision > before.boardRevision);
  assert.equal(dispatchSignal(f.home, {
    ...event, hook_event_name: 'SubagentStop', agent_id: agentId,
  }), null);
  assert.equal(dispatchSignal(f.home, {
    ...event, hook_event_name: 'Stop', turn_id: 'turn-three',
  }), null);
  assert.deepEqual((await f.ok('orchestrate-disarm', {
    turnId: 'turn-three', observerConfig: f.observerConfig,
  })).result, { armed: false, changed: true });
  assert.deepEqual(await f.ok('inspect'), advanced);
});
