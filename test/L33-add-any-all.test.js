// L33-add-any-all: `add`, `add(f)`, `any`, `any(c)`, `any(g; c)`, `all`, `all(c)` and
// `all(g; c)`, against jq-1.8.2's behaviour (the examples are from tests/jq.test). `map`
// (L20) and the `[...]` constructor (L08) are stubs on this head, so the examples' `map(add)`
// and `[any,all]` are tested here as the bare builtins.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { jq } from '../src/index.js';

const run = (filter, input) => [...jq(filter, input)];
const fails = (filter, input, value) => assert.throws(() => run(filter, input), (e) => e.name === 'JqError' && e.value === value);

test('add folds the entries with +, from null', () => {
  assert.deepEqual(run('add', [1, 2, 3]), [6]);
  assert.deepEqual(run('add', ['a', 'b', 'c']), ['abc']);
  assert.deepEqual(run('add', [[3], [4, 5], [6]]), [[3, 4, 5, 6]]);
  // A merged object is null-prototype (newObject), so compare it as JSON, not by prototype.
  assert.equal(JSON.stringify(run('add', [{ a: 1 }, { b: 2 }, { a: 3 }])), JSON.stringify([{ a: 3, b: 2 }]));
  assert.deepEqual(run('add', []), [null]);
  assert.deepEqual(run('add', {}), [null]);
  assert.deepEqual(run('add', { a: 1, b: 2 }), [3]);
  assert.deepEqual(run('add(.[])', [1, 2, 3]), [6]);
  assert.deepEqual(run('add(.)', 5), [5]);
  assert.deepEqual(run('add(.[]+1)', [1, 2]), [5]);
  assert.deepEqual(run('add(.a)', { a: [1, 2] }), [[1, 2]]);
  fails('add', [1, 'a'], 'number (1) and string ("a") cannot be added');
  fails('add', 5, 'Cannot iterate over number (5)');
  fails('add(.,.+10)', [1, 2], 'array ([1,2]) and number (10) cannot be added');
  fails('add(.+10)', [1, 2, 3], 'array ([1,2,3]) and number (10) cannot be added');
});

test('any and all, with no condition', () => {
  assert.deepEqual(run('any', []), [false]);
  assert.deepEqual(run('all', []), [true]);
  assert.deepEqual(run('any', [true]), [true]);
  assert.deepEqual(run('all', [true]), [true]);
  assert.deepEqual(run('any', [false]), [false]);
  assert.deepEqual(run('all', [false]), [false]);
  assert.deepEqual(run('any', [true, false]), [true]);
  assert.deepEqual(run('all', [true, false]), [false]);
  assert.deepEqual(run('any', [null, null, true]), [true]);
  assert.deepEqual(run('all', [null, null, true]), [false]);
  assert.deepEqual(run('any, all', []), [false, true]);
  assert.deepEqual(run('any, all', [true]), [true, true]);
  assert.deepEqual(run('any, all', [false]), [false, false]);
  fails('any', 5, 'Cannot iterate over number (5)');
});

test('any and all with a condition, and a generator', () => {
  assert.deepEqual(run('any(not)', []), [false]);
  assert.deepEqual(run('all(not)', []), [true]);
  assert.deepEqual(run('any(not)', [false]), [true]);
  assert.deepEqual(run('all(not)', [false]), [true]);
  assert.deepEqual(run('any(.>0)', [1, -2]), [true]);
  assert.deepEqual(run('all(.>0)', [1, -2]), [false]);
  assert.deepEqual(run('all(.>0)', [1, 2]), [true]);
  assert.deepEqual(run('any(.==1,.==2)', [1, 2]), [true]);
  assert.deepEqual(run('any(empty)', [1, 2]), [false]);
  assert.deepEqual(run('all(empty)', [1, 2]), [true]);
  assert.deepEqual(run('. as $dot|any($dot[];not)', [1, 2, 3, 4, true, false, 1, 2, 3, 4, 5]), [true]);
  assert.deepEqual(run('. as $dot|any($dot[];not)', [1, 2, 3, 4, true]), [false]);
  assert.deepEqual(run('. as $dot|all($dot[];.)', [1, 2, 3, 4, true, false, 1, 2, 3, 4, 5]), [false]);
  assert.deepEqual(run('. as $dot|all($dot[];.)', [1, 2, 3, 4, true]), [true]);
  assert.deepEqual(run('any(.[]; .>0)', [1, -2]), [true]);
  assert.deepEqual(run('all(.[]; .>0)', [1, -2]), [false]);
  assert.deepEqual(run('any(empty; .)', 5), [false]);
  assert.deepEqual(run('all(empty; .)', 5), [true]);
  fails('all(.>0)', 5, 'Cannot iterate over number (5)');
});

test('the short circuit: an error after the answer never fires', () => {
  assert.deepEqual(run('any(true, error; .)', 'badness'), [true]);
  assert.deepEqual(run('all(false, error; .)', 'badness'), [false]);
  assert.deepEqual(run('any(.[]; if . == 1 then true else error("boom") end)', [1, 2]), [true]);
  assert.deepEqual(run('all(.[]; if . == 1 then false else error("boom") end)', [1, 2]), [false]);
  assert.deepEqual(run('try any(.[]; error) catch .', [1]), [1]);
  fails('any(.[]; error)', [1], 1);
});
