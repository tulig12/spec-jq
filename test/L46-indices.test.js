// L46-indices: indices(i), code point offsets on strings, positions on arrays.

import { test } from 'node:test';
import assert from 'node:assert';
import { jq } from '../src/index.js';

const run = (filter, input) => [...jq(filter, input)];
const fails = (filter, input, value) => assert.throws(() => run(filter, input), (e) => e.name === 'JqError' && e.value === value);

test('positions in an array (L46-indices.ex1)', () => {
  assert.deepEqual(run('indices(1)', [0, 1, 1, 2, 3, 4, 1, 5]), [[1, 2, 6]]);
  assert.deepEqual(run('indices(1.5)', [1.5, 1.5]), [[0, 1]]);
  assert.deepEqual(run('indices(true)', [true, false, true]), [[0, 2]]);
  assert.deepEqual(run('indices(null)', [null, 1, null]), [[0, 2]]);
  assert.deepEqual(run('indices("a")', ['a', 'b', 'a']), [[0, 2]]);
  assert.deepEqual(run('indices(.[0])', [{ a: 1 }, { a: 1 }, { a: 2 }]), [[0, 1]]);
  assert.deepEqual(run('indices(9)', [1, 2]), [[]]);
  assert.deepEqual(run('indices(1)', []), [[]]);
});

test('a subarray needle matches where its elements start (L46-indices.ex2, ex3 shape)', () => {
  assert.deepEqual(run('indices(.[0])', [[1, 2], 0, 1, 2, 3, 1, 4, 2, 5, 1, 2, 6, 7]), [[2, 9]]);
  assert.deepEqual(run('indices(.[0])', [[1, 2], 1]), [[]]);
  assert.deepEqual(run('indices(.[0])', [[1], 1, 2, 1]), [[1, 3]]);
  assert.deepEqual(run('indices(.[0])', [[], 1, 2]), [[]]);
  assert.deepEqual(run('indices(.[0])', [[1, 1], 1, 1, 1]), [[1, 2]]);
  assert.deepEqual(run('indices(.[0])', [[1], [1], [2], [1]]), [[]]);
  assert.deepEqual(run('indices(.[0])', [[[1]], [1], [2], [1]]), [[1, 3]]);
});

test('code point offsets in a string (L46-indices.ex4, ex5, ex6)', () => {
  assert.deepEqual(run('indices(", ")', 'a,b, cd,e, fgh, ijkl'), [[3, 9, 14]]);
  assert.deepEqual(run('indices("o")', '🇬🇧oo'), [[2, 3]]);
  assert.deepEqual(run('indices("o")', 'ƒoo'), [[1, 2]]);
  assert.deepEqual(run('indices("ana")', 'banana'), [[1, 3]]);
  assert.deepEqual(run('indices("aba")', 'xababababax'), [[1, 3, 5, 7]]);
  assert.deepEqual(run('indices("")', 'abc'), [[]]);
  assert.deepEqual(run('indices("z")', 'abc'), [[]]);
  assert.deepEqual(run('indices("😀")', 'a😀b😀'), [[1, 3]]);
});

test('any other input answers as jq index does', () => {
  assert.deepEqual(run('indices("a")', { a: 1, b: 2 }), [1]);
  assert.deepEqual(run('indices("b")', { a: 1 }), [null]);
  assert.deepEqual(run('indices(1)', null), [null]);
  assert.deepEqual(run('indices("a")', null), [null]);
  assert.deepEqual(run('indices(null)', [1, 2, 1]), [[]]);
  // indices([1]) on null raises 'Cannot index null with array ([1])'; the filter needs L08-collections, so the
  // differential harness covers that case against jq instead of this file.
  fails('indices(null)', null, 'Cannot index null with null (null)');
  fails('indices(1)', { a: 1 }, 'Cannot index object with number (1)');
  fails('indices(1)', 'abc', 'Cannot index string with number (1)');
  fails('indices(1)', 5, 'Cannot index number with number (1)');
  fails('indices("a")', true, 'Cannot index boolean with string ("a")');
});
