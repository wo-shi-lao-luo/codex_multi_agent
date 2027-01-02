/** Real Codex app-server, deterministic loopback model and disposable Board/Observer state. */
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import test from 'node:test';
import { sessionLocation } from '../../packages/task-board/src/domain/session.mjs';
import { openStore } from '../../packages/task-board/src/observer/store.mjs';
import { invoke, secret, sourcePath } from './helpers.mjs';
import { makeHookTrace, openNative } from './fixtures/native-probe.mjs';
import { startProvider } from './fixtures/probe-provider.mjs';

const enabled = process.env.CODEX_TEAM_NATIVE_PROBE === '1';
const codex = process.env.CODEX_TEAM_NATIVE_CODEX ?? 'codex';
const evidenceRefs = ['fixture/native-probe'];
const role = 'team-tester';
const goalId = 'native-goal';
const hostId = 'native-probe';
const stopped = { writesStopped: true, processStopped: true };

async function until(find, label) {
  const deadline = Date.now() + 20000;
  while (Date.now() < deadline) {
    const result = find();
    if (result) return result;
    await delay(20);
  }
  throw new Error(`Timed out waiting for ${label}`);
}

async function makeBoard(project, sessionId, env) {
  const profile = { hostId, mainSessionId: sessionId, projectId: 'fixture',
    projectName: 'Probe', sessionName: 'Probe' };
  const { boardPath, sessionKey } = sessionLocation(profile);
  const leadToken = secret();
  let generation;
  let sequence = 0;
  function raw(operation, fields = {}) {
    return invoke(project, boardPath, operation, {
      operationId: `native-${++sequence}`, actorId: 'fixture-lead', leadToken,
      generation, ...fields,
    }, { sessionKey, env });
  }
  async function call(operation, fields) {
    const response = await raw(operation, fields);
    assert.equal(response.code, 0, `${operation}: ${JSON.stringify(response.reply)}`);
    return response.reply;
  }
  const initialized = await call('initialize', { sessionProfile: profile });
  generation = initialized.generation;
  await call('orchestrate-start', { goalId, contractApproved: true,
    packages: ['A', 'C', 'B'].map(id => ({ kind: 'development', task: {
      id, title: id, outcome: 'Native read-only result',
      eligibleRoles: [role], scope: { read: [], write: [] },
      dependencies: id === 'B' ? [{ taskId: 'A', gate: 'accepted-result' }] : [],
      sourceRefs: evidenceRefs, acceptanceRefs: evidenceRefs,
    } })),
  });
  return { call, raw };
}

async function schedule(board, seatCount) {
  const slots = Array.from({ length: seatCount }, () => ({ role }));
  const { result } = await board.call('orchestrate-status', { goalId, slots });
  return { slots, ...result };
}

async function planDispatch(board, seats, expected) {
  const preview = await schedule(board, seats);
  assert.deepEqual(preview.selected.map(task => task.id), expected);
  const { result } = await board.call('orchestrate-next', {
    goalId, expectedRevision: preview.revision, slots: preview.slots, evidenceRefs,
  });
  assert.deepEqual(result.actions.map(action => action.taskId), expected);
  return result.actions;
}

async function bind(board, attempt, agentId) {
  const workerToken = secret();
  const claimToken = secret();
  const { taskId, attemptId } = attempt;
  const worker = { id: agentId, hostId, role, capabilities: ['read'],
    workerToken, mode: 'lead-proxy', principal: { hostId, agentId, evidenceRefs } };
  const { result } = await board.call('orchestrate-bind', {
    goalId, attemptId, taskId, taskRevision: 2, approvalRevision: 2, status: 'known',
    workerId: agentId, hostId, role, evidenceRefs, claimToken, worker,
    capacityObservation: { available: true, evidenceRefs },
  });
  return { taskId, claimToken, assignmentId: result.assignment.id,
    taskRevision: result.task.taskRevision, reportedByWorkerId: agentId };
}

async function complete(board, owner) {
  const { taskId } = owner;
  const submitted = await board.call('lead-proxy-report', { ...owner, action: 'submit',
    ...stopped, evidenceRefs, inputRevision: 'native-fixture-v1' });
  await board.call('accept', { taskId, taskRevision: submitted.result.task.taskRevision,
    gatesSatisfied: true, evidenceRefs });
  const { task } = (await board.call('show', { taskId })).result;
  await board.call('release', { taskId, taskRevision: task.taskRevision, ...stopped });
}

async function probe(t, mode) {
  const fixtures = sourcePath('_work/task-board/test-fixtures');
  await mkdir(fixtures, { recursive: true });
  const root = await mkdtemp(join(fixtures, 'native-'));
  const project = join(root, 'project');
  const home = join(root, 'codex');
  const env = { CODEX_HOME: home, AGENTS_HOME: join(root, 'agents') };
  const homeIdentity = process.platform === 'win32' ? home.toUpperCase() : home;
  const digest = createHash('sha256').update(homeIdentity).digest('hex');
  const profile = join(env.AGENTS_HOME, 'codex-multi-agent', 'observer', 'v1', digest);
  const observer = join(profile, 'data');
  const configPath = join(profile, 'config.json');
  const trace = makeHookTrace(root);
  let server;
  let provider;
  let main;
  let board;
  let claimA;
  let handles;
  let initial;
  let next;

  t.after(async () => {
    await provider?.close();
    await server?.close();
    await rm(root, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
  });
  await Promise.all([mkdir(project), mkdir(home), mkdir(profile, { recursive: true })]);
  await writeFile(configPath, JSON.stringify({
    schema: 1, enabled: true, presentation: 'manual', home: observer,
    dispatchSignals: mode !== 'disabled',
  }));

  const armInput = revision => ({ goalId, agentIds: [handles.A, handles.C],
    turnId: main.turn, observerConfig: configPath, expectedRevision: revision });
  provider = await startProvider({
    mode,
    async arm(ids) {
      handles = ids;
      main = await until(() => trace().find(row => row.name === 'UserPromptSubmit'),
        'the parent prompt hook');
      assert.equal(main.session, thread.id);
      const store = openStore(observer);
      try {
        assert.equal(store.register({ projectRoot: project, sessionId: main.session,
          projectName: 'Probe', sessionName: 'Probe', taskId: 'probe', title: 'Native probe',
        }), true);
      } finally {
        store.close();
      }
      claimA = await bind(board, initial[0], ids.A);
      await bind(board, initial[1], ids.C);
      const readiness = await schedule(board, 1);
      assert.deepEqual(readiness.selected, []);
      if (mode === 'no-signal') return;
      const attempt = await board.raw('orchestrate-arm', armInput(readiness.revision));
      if (mode === 'disabled') assert.equal(attempt.reply.error?.code, 'SERVICE_UNAVAILABLE');
      else assert.equal(attempt.reply.result?.armed, true, JSON.stringify(attempt.reply));
    },
    async completedA(ids) {
      const activity = trace();
      const firstWait = activity.find(row => row.phase === 'input' &&
        row.name === 'PostToolUse' && row.tool?.endsWith('wait_agent'));
      const childStop = activity.find(row => row.name === 'SubagentStop' && row.agent === ids.A);
      assert.ok(childStop?.at <= firstWait?.at, 'A stopped before the real wait post-hook');
      assert.ok(!activity.some(row => row.name === 'SubagentStop' && row.agent === ids.C));
      // These are fixture Lead actions on actual Board state; the advisory hook cannot perform them.
      assert.deepEqual((await schedule(board, 1)).selected, []);
      await complete(board, claimA);
      assert.deepEqual((await schedule(board, 1)).selected.map(task => task.id), ['B']);
    },
    async prepareB() {
      [next] = await planDispatch(board, 1, ['B']);
    },
    async bindB(id) {
      await bind(board, next, id);
    },
  });
  server = await openNative(codex, { root, project, home, configPath, url: provider.url });
  const { thread } = await server.request('thread/start', { cwd: project, ephemeral: true,
    sandbox: 'read-only', approvalPolicy: 'never' });
  board = await makeBoard(project, thread.id, env);
  initial = await planDispatch(board, 2, ['A', 'C']);
  const { turn } = await server.request('turn/start', { threadId: thread.id,
    input: [{ type: 'text', text: 'NATIVE MAIN PROBE', text_elements: [] }] });

  try {
    await until(() => {
      if (provider.failures.length) throw provider.failures[0];
      const ended = server.events.find(event => event.method === 'turn/completed' &&
        event.params.threadId === thread.id);
      assert.ok(!ended, `Main ended before setup: ${JSON.stringify(ended?.params.turn.error)}`);
      return main && handles && provider.isWaiting();
    }, 'initial model setup');
    assert.equal(main.turn, turn.id);
    if (mode === 'interrupt') {
      await server.request('turn/interrupt', { threadId: thread.id, turnId: turn.id });
    }

    const completion = await until(() => server.events.find(event =>
      event.method === 'turn/completed' && event.params.threadId === thread.id),
    'main native turn completion');
    assert.deepEqual(provider.failures, []);
    assert.equal(completion.params.turn.status, mode === 'interrupt' ? 'interrupted' : 'completed');
    const activity = trace();
    const signals = activity.filter(row => row.phase === 'output' && row.signal);
    const spawns = provider.trace.filter(row => row.kind === 'spawn');
    assert.deepEqual(spawns.map(row => row.actor), mode === 'signal' ? ['A', 'C', 'B'] : ['A', 'C']);
    assert.equal(signals.length, mode === 'signal' ? 1 : 0);
    for (const actor of ['A', 'C']) {
      assert.ok(activity.some(row => row.name === 'SubagentStart' && row.agent === handles[actor]));
    }
    if (mode === 'interrupt') {
      assert.ok(activity.some(row => row.name === 'Interrupt' && row.turn === main.turn));
      const { revision } = await schedule(board, 1);
      const rearm = await board.call('orchestrate-arm', armInput(revision));
      assert.deepEqual(rearm.result, { armed: false, changed: false });
      return;
    }
    const starts = provider.trace.filter(row => row.kind === 'worker-start');
    const aReply = provider.trace.find(row => row.kind === 'worker-reply' && row.actor === 'A');
    assert.ok(starts.find(row => row.actor === 'C').at <= aReply.at, 'A and C overlapped');
    if (mode === 'signal') {
      const beforeRelease = provider.trace.filter(row =>
        ['checkpoint', 'repeated-checkpoint'].includes(row.kind));
      assert.deepEqual(beforeRelease.map(row => row.signals), [1, 1]);
      const cReply = provider.trace.find(row => row.kind === 'worker-reply' && row.actor === 'C');
      const bStart = starts.find(row => row.actor === 'B');
      assert.ok(provider.trace.indexOf(bStart) < provider.trace.indexOf(cReply),
        'B started while C still awaited its response');
      const bStop = activity.find(row => row.name === 'SubagentStop' && row.actor === 'B');
      assert.ok(bStop?.at <= cReply.at, 'B completed before C was released');
      assert.equal(signals[0].name, 'PostToolUse');
      assert.equal(signals[0].turn, main.turn);
      t.diagnostic(JSON.stringify({
        providerOverlapMs: aReply.at - Math.max(...starts.filter(row => row.actor !== 'B')
          .map(row => row.at)),
        signalToBStartMs: bStart.at - signals[0].at,
        bStartBeforeCReplyMs: cReply.at - bStart.at,
      }));
    }
  } catch (error) {
    t.diagnostic(JSON.stringify({
      trace: trace().map(({ name, phase, session, turn, agent, tool, actor }) =>
        ({ name, phase, tool, actor, isParentSession: session === thread.id,
          isParentTurn: turn === main?.turn, isChildA: agent === handles?.A })),
      model: provider.trace,
      warnings: server.events.filter(event => event.method === 'error' ||
        event.method === 'hook/completed' && event.params.run.status !== 'completed')
        .map(event => event.params.error?.message ?? event.params.run.entries),
      stderr: server.diagnostics(),
    }));
    throw error;
  }
}

for (const mode of ['signal', 'disabled', 'no-signal', 'interrupt']) {
  test(`native orchestration: ${mode}`, { skip: !enabled, timeout: 60000 }, t => probe(t, mode));
}
