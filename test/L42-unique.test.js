// L42-unique: unique and unique_by(f) sort first, then keep the first of each equal run.

import { test } from 'node:test';
import assert from 'node:assert';
import { jq } from '../src/index.js';
import { compare } from '../src/eval/compare.js';

const run = (filter, input) => [...jq(filter, input)];
const fails = (filter, input, value) => assert.throws(() => run(filter, input), (e) => e.name === 'JqError' && e.value === value);

test('dedups in sorted order (L42-unique.ex1, ex2)', () => {
  assert.deepEqual(run('unique', [1, 2, 5, 3, 5, 3, 1, 3]), [[1, 2, 3, 5]]);
  assert.deepEqual(run('unique', []), [[]]);
  assert.deepEqual(run('unique', [3, 1, 2, 1, 3]), [[1, 2, 3]]);
  assert.deepEqual(run('unique', ['b', 'a', 'b']), [['a', 'b']]);
  assert.deepEqual(run('unique', [[2], [1], [2]]), [[[1], [2]]]);
  assert.deepEqual(run('unique', [{ a: 1 }, { a: 1, b: 2 }, { a: 1 }]), [[{ a: 1 }, { a: 1, b: 2 }]]);
});

test('unique_by keeps the first of each key group, in sorted key order', () => {
  assert.deepEqual(run('unique_by(.a)', [{ a: 1, i: 0 }, { a: 2, i: 1 }, { a: 1, i: 2 }]),
    [[{ a: 1, i: 0 }, { a: 2, i: 1 }]]);
  assert.deepEqual(run('unique_by(empty)', [3, 1, 2]), [[3]]);
  assert.deepEqual(run('unique_by(.)', [3, 1, 2, 1]), [[1, 2, 3]]);
});

test('NaN never equals itself, so two NaNs both stay', () => {
  assert.deepEqual(run('unique', [Number.NaN, Number.NaN, 1]), [[Number.NaN, Number.NaN, 1]]);
});

test('errors: a value that cannot be deduped, iterated, or keyed', () => {
  fails('unique', 5, 'number (5) cannot be sorted, as it is not an array');
  fails('unique', 'ab', 'string ("ab") cannot be sorted, as it is not an array');
  fails('unique', null, 'null (null) cannot be sorted, as it is not an array');
  fails('unique_by(.)', { b: 1, a: 2 },
    'object ({"b":1,"a":2}) and array ([[1],[2]]) cannot be sorted, as they are not both arrays');
  fails('unique_by(.)', 5, 'Cannot iterate over number (5)');
  fails('unique_by(.a.b)', [{ a: 1 }], 'Cannot index number with string ("b")');
});

test('comparison deeper than jq allows raises (L42-unique.ex3 shape)', () => {
  let deep = [];
  for (let i = 0; i < 10001; i += 1) deep = [deep];
  assert.throws(() => compare(deep, deep), (e) => e.name === 'JqError' && e.value === 'Comparison too deep');
});
