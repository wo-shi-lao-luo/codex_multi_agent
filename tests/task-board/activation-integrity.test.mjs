// Exercise Lead-only eligibility at the real CLI and the copied native wrapper boundary.
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { cp, mkdir, mkdtemp, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { invoke, secret, sourcePath } from './helpers.mjs';

const activationEntry = sourcePath('packages/task-board/src/cli/activation.mjs');

async function fixture(t) {
  const parent = sourcePath('_work/task-board/test-fixtures');
  await mkdir(parent, { recursive: true });
  const root = await mkdtemp(join(parent, 'activation-integrity-'));
  t.after(() => rm(root, { recursive: true, force: true }));

  const request = {
    action: 'activate',
    actorId: 'lead',
    executionApproved: true,
    sessionProfile: {
      hostId: 'fixture-host',
      mainSessionId: 'fixture-main',
      projectId: 'fixture-project',
      projectName: 'Fixture project',
      sessionName: 'Fixture session',
    },
    task: {
      id: 'eligible-work',
      title: 'Bounded work',
      outcome: 'Verified work',
      sourceRefs: ['fixture/work'],
      acceptanceRefs: ['fixture/acceptance'],
    },
    leadToken: secret(),
    claimToken: secret(),
    serviceControlToken: secret(),
  };
  const env = { ...process.env, GIT_CEILING_DIRECTORIES: parent,
    CODEX_BOARD_SERVICE_HOME: join(root, 'hub') };

  function run(input) {
    return spawnSync(process.execPath, [activationEntry, '--project-root', root, '--stdin', '--record-only'], {
      input: JSON.stringify(input), encoding: 'utf8', env, timeout: 20000,
    });
  }

  async function show(activation, taskId = request.task.id) {
    const response = await invoke(root, activation.boardPath, 'show', {
      actorId: request.actorId, leadToken: request.leadToken, taskId,
    }, { sessionKey: activation.sessionKey });
    assert.equal(response.code, 0, JSON.stringify(response.reply));
    return response.reply.result;
  }

  return { root, request, run, show, env };
}

function result(child) {
  assert.equal(child.error, undefined, child.error?.message);
  return JSON.parse(child.stdout).result;
}

function assertRejected(child, fields) {
  const reply = result(child);
  assert.equal(reply.state, 'activation-pending', JSON.stringify(reply));
  assert.equal(child.status, 2, child.stderr);
  assert.equal(reply.taskExecution, 'not-resumed');
  assert.equal(reply.reasonCode, 'LEAD_INLINE_TASK_REQUIRED');
  assert.deepEqual(reply.invalidFields, fields);
  assert.match(reply.nextStep, /sync-task prepare/);
}

const conflicts = [
  { name: 'frozen dependency', patch: {
    dependencies: [{ taskId: 'source', gate: 'frozen-submission' }],
  }, fields: ['task.dependencies'] },
  { name: 'independent verification', patch: {
    verification: { kind: 'independent-test', subjectTaskId: 'source' },
  }, fields: ['task.verification'] },
  { name: 'foreign read', patch: {
    scope: { read: [{ workspaceId: 'secondary', path: 'src' }], write: [] },
  }, fields: ['task.scope.read'] },
  { name: 'delegated role', patch: { eligibleRoles: ['team-backend-engineer'] }, fields: ['task.eligibleRoles'] },
  { name: 'mixed roles', patch: { eligibleRoles: ['lead', 'backend'] }, fields: ['task.eligibleRoles'] },
  { name: 'explicit inline opt-out', patch: { allowLeadInline: false }, fields: ['task.allowLeadInline'] },
  { name: 'empty roles and null opt-in', patch: { eligibleRoles: [], allowLeadInline: null },
    fields: ['task.eligibleRoles', 'task.allowLeadInline'] },
];

for (const action of ['activate', 'resume', 'prepare-request']) {
  for (const { name, patch, fields } of conflicts) {
    // Reject this explicit restriction before even creating a private request.
    test(`ACTIVATION.${action} rejects ${name} before writing Board or private state`, async t => {
      const f = await fixture(t);
      const task = { ...f.request.task, ...patch };
      const child = f.run({ ...f.request, action, task });
      assertRejected(child, fields);
      assert.deepEqual(await readdir(f.root), []);
    });
  }
}

// Equivalent Lead contracts must resume the same claim without changing its identity.
test('ACTIVATION.omitted and explicit Lead defaults share the same persisted contract', async t => {
  const f = await fixture(t);
  const first = result(f.run(f.request));
  assert.equal(first.state, 'enabled', JSON.stringify(first));
  const current = await f.show(first);
  assert.deepEqual(current.task.eligibleRoles, ['lead']);
  assert.equal(current.task.allowLeadInline, true);
  assert.equal(current.assignment.workerId, 'lead');

  const task = { ...f.request.task, eligibleRoles: ['lead'], allowLeadInline: true };
  const resumed = result(f.run({ ...f.request, action: 'resume', task }));
  assert.equal(resumed.state, 'enabled', JSON.stringify(resumed));
  const after = await f.show(resumed);
  assert.deepEqual(after.task, current.task);
  assert.deepEqual(after.assignment, current.assignment);

  // A retained first-report marker must never allow Lead-only resume with a frozen dependency.
  const incompatible = { ...f.request.task, ...conflicts[0].patch };
  assertRejected(f.run({ ...f.request, action: 'resume', task: incompatible }), ['task.dependencies']);
  assert.deepEqual(await f.show(first), current);
});

// Reusing real authority for a new task must not overwrite restrictions or create a file.
test('ACTIVATION.TaskPath rejects before writing a next-task handoff or changing an existing Board', async t => {
  const f = await fixture(t);
  const prepared = result(f.run({ ...f.request, action: 'prepare-request' }));
  assert.equal(prepared.state, 'prepared', JSON.stringify(prepared));
  Object.assign(f.request, JSON.parse(await readFile(prepared.requestPath, 'utf8')));
  const first = result(f.run(f.request));
  assert.equal(first.state, 'enabled', JSON.stringify(first));
  const skill = join(f.root, 'candidate', 'team-core');
  await mkdir(join(skill, 'scripts'), { recursive: true });
  await mkdir(join(skill, 'runtime'));
  for (const filename of ['activate-board.ps1', 'board-runtime.ps1']) {
    await cp(sourcePath('skills/team-core/scripts', filename), join(skill, 'scripts', filename));
  }
  await cp(sourcePath('skills/team-core/runtime/node-runtime.json'), join(skill, 'runtime/node-runtime.json'));
  await cp(sourcePath('packages/task-board'), join(skill, 'runtime/task-board'), { recursive: true });

  const retainedPath = prepared.requestPath;
  const specPath = join(f.root, 'new-task.json');
  const boardDir = join(f.root, first.boardPath);
  const journalPath = join(boardDir, 'activation.json');
  const before = await readdir(boardDir);
  const journal = await readFile(journalPath);
  const original = await f.show(first);
  const agentsHome = resolve(dirname(process.execPath), '../../../../..');

  for (const { patch, fields } of conflicts) {
    const task = { ...f.request.task, id: 'delegated-work', ...patch };
    const spec = { executionApproved: true, task };
    // Check both bare preparation and the combined PowerShell entry.
    await writeFile(specPath, JSON.stringify(spec));
    const child = spawnSync('pwsh', [
      '-NoProfile', '-File', join(skill, 'scripts', 'activate-board.ps1'),
      '-ProjectRoot', f.root, '-AgentsHome', agentsHome, '-RequestPath', retainedPath, '-TaskPath', specPath,
    ], { encoding: 'utf8', env: f.env, timeout: 25000 });
    assertRejected(child, fields);
    assertRejected(f.run({ ...f.request, action: 'prepare-next-task', nextTask: spec }), fields);
    assert.deepEqual(await readdir(boardDir), before, 'No private next-task request can be persisted');
    assert.deepEqual(await readFile(journalPath), journal);
    assert.deepEqual(await f.show(first), original);
  }
});
