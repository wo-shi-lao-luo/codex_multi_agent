/** Check observer presentation rules without starting a Board or requesting a browser session. */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import vm from 'node:vm';

const source = readFileSync(new URL('../../packages/task-board/web/observer.js', import.meta.url),
  'utf8');

function presentationRules() {
  // Only bootstrap stubs are needed. Rendered layout and input flows are browser checks.
  const listener = { addEventListener() {} };
  const context = vm.createContext({
    document: { getElementById: () => listener },
    window: listener,
    setInterval: () => 1,
    fetch: () => new Promise(() => {}),
    AbortSignal: { timeout: () => undefined },
  });
  vm.runInContext(source, context);
  return vm.runInContext('({ sortTasks, selectActivity, roleLabel })', context);
}

test('ongoing tasks appear before verification items even with a newer verification timestamp', () => {
  const { sortTasks } = presentationRules();
  const ordered = sortTasks([
    { id: 'verify', status: 'verify', updatedAt: '2026-12-25T14:00:00Z' },
    { id: 'done', status: 'done', updatedAt: '2026-12-25T12:00:00Z' },
    { id: 'running', status: 'running', updatedAt: '2026-12-25T13:00:00Z' },
    null,
  ]);

  assert.deepEqual(Array.from(ordered, task => task.id), ['running', 'verify', 'done']);
});

test('a delayed child start cannot displace a matching stop or a start in the next turn', () => {
  const { selectActivity } = presentationRules();
  const actor = { agentKey: 'agent-a' };
  const observed = selectActivity([
    { ...actor, turnKey: 'first', event: 'SubagentStart', at: '2026-12-25T12:00:03Z' },
    { ...actor, turnKey: 'second', event: 'SubagentStart', at: '2026-12-25T12:00:05Z' },
    { ...actor, turnKey: 'first', event: 'SubagentStop', at: '2026-12-25T12:00:02Z' },
    { event: 'SubagentStart', at: '2026-12-25T12:00:01Z' },
  ]);

  assert.deepEqual(Array.from(observed, entry => [entry.turnKey, entry.event]), [
    ['second', 'SubagentStart'],
    ['first', 'SubagentStop'],
    [undefined, 'SubagentStart'],
  ]);
});

test('the role label never echoes an unknown executor identifier', () => {
  const { roleLabel } = presentationRules();
  assert.equal(roleLabel('Lead'), '主 Agent');
  assert.equal(roleLabel('team-tester'), '测试工程师');
  assert.equal(roleLabel('未知 Agent'), '未知 Agent');
  assert.equal(roleLabel('45eaeeee-44ff-4111-af90-f00000000100'), undefined);
});
