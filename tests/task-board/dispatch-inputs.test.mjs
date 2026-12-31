// Verify how the scheduler derives and preserves a checkout check across versions.
import test from 'node:test';
import assert from 'node:assert/strict';
import { executionRoots } from '../../packages/task-board/src/coordination/dispatch-inputs.mjs';
import { consumeDispatch } from '../../packages/task-board/src/coordination/dispatch.mjs';

const task = {
  id: 'verify', workspaceId: 'main',
  scope: { read: [{ workspaceId: 'slice', path: 'code' }], write: [] },
};

// A retained invitation created before read pins existed must fail closed without being consumed.
test('an older invitation cannot authorize an unchecked read checkout', () => {
  const pending = { taskId: task.id, status: 'known', selection: { requiredWorkspaces: [] } };
  const tx = { board: { dispatchAttempts: [pending] } };
  assert.throws(() => consumeDispatch(tx, task, { id: 'unused' }), { code: 'INVALID_INPUT' });
  assert.equal(pending.assignmentId, undefined);
});

// Main-only tasks may use an ordinary directory. Any remote read, write or typed input
// must be pinned once, including a reverse lookup into main from a linked checkout.
test('checkout checks include explicit sources and deduplicate shared read/write roots', () => {
  const scope = { read: [], write: ['notes'] };
  assert.deepEqual(executionRoots({ scope }), []);
  assert.deepEqual(executionRoots({ workspaceId: 'main', scope }), []);
  assert.deepEqual(executionRoots({ ...task, sourceRefs: [{ workspaceId: 'assets' }],
    scope: { ...task.scope, write: [{ workspaceId: 'slice', path: 'tests' }] } }),
    ['slice', 'assets']);
  assert.deepEqual(executionRoots({ workspaceId: 'slice',
    scope: { read: [{ workspaceId: 'main', path: 'spec' }], write: [] } }), ['slice', 'main']);
});
