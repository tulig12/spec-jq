// L22-foreach: `foreach SOURCE as $x (INIT; UPDATE)` and `(INIT; UPDATE; EXTRACT)`, against
// jq-1.8.2's behaviour (the examples are from tests/jq.test). Only `$x` patterns are tested
// here: the array and object patterns are L24-destructure's, still a stub on this head, and
// the `[...]` and `{...}` constructors (L08) and `*` (L10) are stubs too, so the examples'
// brackets are dropped and the filters below use only landed constructs.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { jq } from '../src/index.js';

const run = (filter, input) => [...jq(filter, input)];
const fails = (filter, input, value) => assert.throws(() => run(filter, input), (e) => e.name === 'JqError' && e.value === value);

test('the running total, two and three expressions', () => {
  assert.deepEqual(run('foreach .[] as $x (0; . + $x)', [1, 2, 3]), [1, 3, 6]);
  assert.deepEqual(run('foreach .[] as $x (0; . + $x; .)', [1, 2, 3]), [1, 3, 6]);
  assert.deepEqual(run('foreach .[] as $x (0; . + $x; $x)', [1, 2, 3]), [1, 2, 3]);
  assert.deepEqual(run('foreach .[] as $x (0; . + $x; ., .)', [1, 2, 3]), [1, 1, 3, 3, 6, 6]);
  assert.deepEqual(run('foreach -.[] as $x (0; . + $x)', [1, 2, 3]), [-1, -3, -6]);
  assert.deepEqual(run('foreach .[] as $x (0; . + $x) as $x | $x', [1, 2, 3]), [1, 3, 6]);
  assert.deepEqual(run('foreach .[] as $try (1 as $catch | $catch - 1; . + $try; .)', [10, 9, 8, 7]), [10, 19, 27, 34]);
  assert.deepEqual(run('foreach (.[] + .[]) as $x (0; . + $x)', [1, 2]), [2, 5, 8, 12]);
});

test('several INIT outputs re-run the source on the input', () => {
  assert.deepEqual(run('foreach .[] as $x (0, 1; . + $x)', [1, 2]), [1, 3, 2, 4]);
  assert.deepEqual(run('foreach .[] as $x ((10, 20); . + $x)', [1, 2]), [11, 13, 21, 23]);
  assert.deepEqual(run('foreach (1,2) as $x (.a; . + $x)', { a: 10 }), [11, 13]);
  assert.deepEqual(run('foreach (.+1,.+2) as $x (0; . + $x)', 5), [6, 13]);
});

test('several UPDATE outputs, and an UPDATE that yields nothing', () => {
  assert.deepEqual(run('foreach .[] as $x (0; . + $x, . + $x + 100)', [1, 2]), [1, 101, 103, 203]);
  assert.deepEqual(run('foreach .[] as $x (0; if $x == 2 then empty else . + $x end)', [1, 2, 3]), [1, 3]);
  assert.deepEqual(run('foreach .[] as $x (0; empty)', [1, 2]), []);
  assert.deepEqual(run('foreach .[] as $x (empty; . + $x)', [1, 2]), []);
  assert.deepEqual(run('foreach empty as $x (0; . + $x)', 5), []);
  assert.deepEqual(run('foreach .[] as $x (0; . + $x)', []), []);
});

test('a string accumulator, nesting and pipes', () => {
  assert.deepEqual(run('foreach .[] as $x ("s"; . + $x)', ['a', 'b']), ['sa', 'sab']);
  assert.deepEqual(run('foreach .[] as $x (0; foreach $x[] as $y (0; . + $y))', [[1, 2], [3]]), [1, 3, 3]);
  assert.deepEqual(run('foreach .[] as $x (0; . + $x) | . + 100', [1, 2]), [101, 103]);
  assert.deepEqual(run('foreach .[] as $x (0; . + $x), foreach .[] as $x (10; . + $x)', [1, 2]), [1, 3, 11, 13]);
  assert.deepEqual(run('foreach .[] as $x (0; . + $x + $x)', [2, 3]), [4, 10]);
  assert.deepEqual(run('foreach .[] as $x (0; . + $x; . + $x)', [1, 2]), [2, 5]);
  assert.deepEqual(run('foreach .a[] as $x (0; . + $x)', { a: [1, 2] }), [1, 3]);
});

test('an error leaves the outputs before it', () => {
  fails('foreach .[] as $x (0; if $x > 1 then error("boom") else . + $x end)', [1, 2], 'boom');
  assert.deepEqual(run('try foreach .[] as $x (0; if $x > 1 then error("boom") else . + $x end) catch .', [1, 2]), [1, 'boom']);
  fails('foreach .[] as $x (0; . + $x)', 5, 'Cannot iterate over number (5)');
  assert.deepEqual(run('try foreach .[] as $x (0; . + $x) catch .', 5), ['Cannot iterate over number (5)']);
});

test('the forms that do not compile', () => {
  assert.throws(() => run('foreach .[] as $x (. + $x; .)', [1]), (e) => e.name === 'JqCompileError' && e.message === '$x is not defined');
  assert.throws(() => run('foreach .[] as $x (0)', [1]), (e) => e.name === 'JqCompileError');
  assert.throws(() => run('foreach .[] as $x (0; .; .; .)', [1]), (e) => e.name === 'JqCompileError');
});
