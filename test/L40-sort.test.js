// L40-sort: sort and sort_by(f), stable, by every output of f, in jq's total order.

import { test } from 'node:test';
import assert from 'node:assert';
import { jq } from '../src/index.js';
import { compare } from '../src/eval/compare.js';

const run = (filter, input) => [...jq(filter, input)];
const fails = (filter, input, value) => assert.throws(() => run(filter, input), (e) => e.name === 'JqError' && e.value === value);

test('sorts every kind in jq order (L40-sort.ex1)', () => {
  const input = [42, [2, 5, 3, 11], 10, { a: 42, b: 2 }, { a: 42 }, true, 2, [2, 6], 'hello', null,
    [2, 5, 6], { a: [], b: 1 }, 'abc', 'ab', [3, 10], {}, false, 'abcd', null];
  assert.deepEqual(run('sort', input), [[
    null, null, false, true, 2, 10, 42, 'ab', 'abc', 'abcd', 'hello',
    [2, 5, 3, 11], [2, 5, 6], [2, 6], [3, 10], {}, { a: 42 }, { a: 42, b: 2 }, { a: [], b: 1 }]]);
  assert.deepEqual(run('sort', []), [[]]);
  assert.deepEqual(run('sort', [3, 1, 2, 1]), [[1, 1, 2, 3]]);
  assert.deepEqual(run('sort', ['b', 'a', 'aa', 'ab']), [['a', 'aa', 'ab', 'b']]);
});

test('sort_by keys on every output of the filter, stably', () => {
  const rows = [{ a: 1, b: 4, c: 14 }, { a: 4, b: 1, c: 3 }, { a: 1, b: 4, c: 3 }, { a: 0, b: 2, c: 43 }];
  assert.deepEqual(run('sort_by(.a)', rows), [[
    { a: 0, b: 2, c: 43 }, { a: 1, b: 4, c: 14 }, { a: 1, b: 4, c: 3 }, { a: 4, b: 1, c: 3 }]]);
  assert.deepEqual(run('sort_by(.a, .b)', rows), [[
    { a: 0, b: 2, c: 43 }, { a: 1, b: 4, c: 14 }, { a: 1, b: 4, c: 3 }, { a: 4, b: 1, c: 3 }]]);
  assert.deepEqual(run('sort_by(.b, .c)', rows), [[
    { a: 4, b: 1, c: 3 }, { a: 0, b: 2, c: 43 }, { a: 1, b: 4, c: 3 }, { a: 1, b: 4, c: 14 }]]);
  assert.deepEqual(run('sort_by(.)', [3, 1, 2]), [[1, 2, 3]]);
  assert.deepEqual(run('sort_by(empty)', [3, 1, 2]), [[3, 1, 2]]);
  assert.deepEqual(run('sort_by(.missing)', [{ a: 1 }, { a: 2 }]), [[{ a: 1 }, { a: 2 }]]);
  assert.deepEqual(run('sort_by(.[1])', [[2, 2], [1, 9], [2, 1]]), [[[2, 1], [2, 2], [1, 9]]]);
});

test('sort_by on an object keys the values in order, then refuses', () => {
  fails('sort_by(.)', { a: 5 }, 'object ({"a":5}) and array ([[5]]) cannot be sorted, as they are not both arrays');
  fails('sort_by(.)', { b: 1, a: 2 },
    'object ({"b":1,"a":2}) and array ([[1],[2]]) cannot be sorted, as they are not both arrays');
  fails('sort_by(.a)', { x: { a: 1 } },
    'object ({"x":{"a":1}}) and array ([[1]]) cannot be sorted, as they are not both arrays');
});

test('errors: a value that cannot be sorted, iterated, or keyed', () => {
  fails('sort', 5, 'number (5) cannot be sorted, as it is not an array');
  fails('sort', 'ab', 'string ("ab") cannot be sorted, as it is not an array');
  fails('sort', null, 'null (null) cannot be sorted, as it is not an array');
  fails('sort', true, 'boolean (true) cannot be sorted, as it is not an array');
  fails('sort', { a: 1 }, 'object ({"a":1}) cannot be sorted, as it is not an array');
  fails('sort_by(.)', 5, 'Cannot iterate over number (5)');
  fails('sort_by(.)', 'x', 'Cannot iterate over string ("x")');
  fails('sort_by(.)', null, 'Cannot iterate over null (null)');
  fails('sort_by(.a.b)', [{ a: 1 }], 'Cannot index number with string ("b")');
  fails('sort_by(.a.b)', [{ a: { b: 1 } }, { a: 1 }], 'Cannot index number with string ("b")');
});

test('comparison deeper than jq allows raises (L40-sort.ex2 shape)', () => {
  let deep = [];
  for (let i = 0; i < 10001; i += 1) deep = [deep];
  assert.throws(() => compare(deep, deep), (e) => e.name === 'JqError' && e.value === 'Comparison too deep');
});
