/** Exercise the dispatch policy with prevalidated candidates and individual available seats. */
import assert from 'node:assert/strict';
import test from 'node:test';
import { chooseBatch } from '../../packages/task-board/src/coordination/dispatch-plan.mjs';

test('ranks by positive priority, unlocks and code-unit IDs without mutating input', () => {
  const options = Object.freeze([0, 1, 2, 3, 4, 5]);
  const items = Object.freeze([
    Object.freeze({ id: 'unprioritized', priority: 0, unlocks: 100, options }),
    Object.freeze({ id: 'a', priority: 2, unlocks: 2, options }),
    Object.freeze({ id: 'later', priority: 3, unlocks: 100, options }),
    Object.freeze({ id: 'Z', priority: 2, unlocks: 2, options }),
    Object.freeze({ id: 'unlocks-more', priority: 2, unlocks: 3, options }),
    Object.freeze({ id: 'first', priority: 1, unlocks: 0, options }),
  ]);
  const slots = Object.freeze(options.map(() => Object.freeze({ role: 'tester' })));
  const result = chooseBatch(items, slots, () => false);

  assert.deepEqual(result.selected.map(({ id }) => id), [
    'first', 'unlocks-more', 'Z', 'a', 'later', 'unprioritized',
  ]);
  assert.deepEqual(result.deferred, []);
  assert.deepEqual(chooseBatch(items.toReversed(), slots, () => false), result);
});

test('rematches a chain of flexible candidates and keeps every higher-ranked selection', () => {
  const items = [
    { id: 'first', priority: 1, unlocks: 0, options: [0, 1] },
    { id: 'second', priority: 2, unlocks: 0, options: [1, 2] },
    { id: 'constrained', priority: 3, unlocks: 0, options: [0] },
  ];
  const slots = [{ role: 'backend' }, { role: 'frontend' }, { role: 'tester' }];

  assert.deepEqual(chooseBatch(items, slots, () => false), {
    selected: [
      { id: 'first', slot: 1 },
      { id: 'second', slot: 2 },
      { id: 'constrained', slot: 0 },
    ],
    deferred: [],
  });
});

test('defers a candidate when its compatible seats are exhausted despite a free seat', () => {
  const items = [
    { id: 'first', priority: 1, unlocks: 0, options: [0] },
    { id: 'blocked', priority: 2, unlocks: 0, options: [0] },
    { id: 'next', priority: 3, unlocks: 0, options: [1] },
    { id: 'no-role', priority: 4, unlocks: 0, options: [] },
  ];
  const slots = [{ role: 'backend' }, { role: 'tester' }];

  assert.deepEqual(chooseBatch(items, slots, () => false), {
    selected: [{ id: 'first', slot: 0 }, { id: 'next', slot: 1 }],
    deferred: [
      { id: 'blocked', reason: 'capacity' },
      { id: 'no-role', reason: 'no-compatible-slot' },
    ],
  });
});

test('checks the second accepted candidate for conflict even when all seats are occupied', () => {
  const first = { id: 'first', priority: 1, unlocks: 0, options: [0] };
  const second = { id: 'second', priority: 2, unlocks: 0, options: [1] };
  const blocked = { id: 'blocked', priority: 3, unlocks: 0, options: [0, 1] };
  const slots = [{ role: 'backend' }, { role: 'frontend' }];
  // Identity checks require the callback to receive both original items.
  const conflicts = (a, b) => [a, b].includes(blocked) && [a, b].includes(second);

  assert.deepEqual(chooseBatch([blocked, first, second], slots, conflicts), {
    selected: [{ id: 'first', slot: 0 }, { id: 'second', slot: 1 }],
    deferred: [{ id: 'blocked', reason: 'batch-conflict' }],
  });
});

test('reports no compatible seat with empty capacity', () => {
  const item = { id: 'waiting', priority: 0, unlocks: 0, options: [] };

  assert.deepEqual(chooseBatch([item], [], () => false), {
    selected: [],
    deferred: [{ id: 'waiting', reason: 'no-compatible-slot' }],
  });
});

test('uses separate seats for the same role and then reports capacity', () => {
  const items = [
    { id: 'first', priority: 1, unlocks: 0, options: [0, 1] },
    { id: 'second', priority: 2, unlocks: 0, options: [0, 1] },
    { id: 'third', priority: 3, unlocks: 0, options: [0, 1] },
  ];
  const slots = [
    { role: 'tester', workerId: 'reviewer-a' },
    { role: 'tester', workerId: 'reviewer-b' },
  ];

  assert.deepEqual(chooseBatch(items, slots, () => false), {
    selected: [{ id: 'first', slot: 0 }, { id: 'second', slot: 1 }],
    deferred: [{ id: 'third', reason: 'capacity' }],
  });
});
