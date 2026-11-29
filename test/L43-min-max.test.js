// L43-min-max: min, max, min_by(f) and max_by(f). min takes the first of equal minima, max the last of equal
// maxima; an empty array answers null.

import { test } from 'node:test';
import assert from 'node:assert';
import { jq } from '../src/index.js';

const run = (filter, input) => [...jq(filter, input)];
const fails = (filter, input, value) => assert.throws(() => run(filter, input), (e) => e.name === 'JqError' && e.value === value);

test('plain extremes (L43-min-max.ex1 pieces, ex2 pieces)', () => {
  const rows = [[4, 2, 'a'], [3, 1, 'a'], [2, 4, 'a'], [1, 3, 'a']];
  assert.deepEqual(run('min', rows), [[1, 3, 'a']]);
  assert.deepEqual(run('max', rows), [[4, 2, 'a']]);
  assert.deepEqual(run('min_by(.[1])', rows), [[3, 1, 'a']]);
  assert.deepEqual(run('max_by(.[1])', rows), [[2, 4, 'a']]);
  assert.deepEqual(run('min_by(.[2])', rows), [[4, 2, 'a']]);
  assert.deepEqual(run('max_by(.[2])', rows), [[1, 3, 'a']]);
  assert.deepEqual(run('min', []), [null]);
  assert.deepEqual(run('max', []), [null]);
  assert.deepEqual(run('min_by(.)', []), [null]);
  assert.deepEqual(run('max_by(.)', []), [null]);
  assert.deepEqual(run('min', [3, 1, 2]), [1]);
  assert.deepEqual(run('max', [3, 1, 2]), [3]);
  assert.deepEqual(run('min', ['b', 'a']), ['a']);
  assert.deepEqual(run('max', [null, false, true, 1, 'a', [], {}]), [{}]);
});

test('ties: min_by takes the first, max_by the last', () => {
  const rows = [{ a: 2, i: 0 }, { a: 1, i: 1 }, { a: 2, i: 2 }];
  assert.deepEqual(run('min_by(.a)', rows), [{ a: 1, i: 1 }]);
  assert.deepEqual(run('max_by(.a)', rows), [{ a: 2, i: 2 }]);
  assert.deepEqual(run('min', [2, 1, 1]), [1]);
  assert.deepEqual(run('max', [2, 2, 1]), [2]);
});

test('NaN: min keeps it, max drops it', () => {
  assert.deepEqual(run('min', [Number.NaN, 1]), [Number.NaN]);
  assert.deepEqual(run('max', [Number.NaN, 1]), [1]);
  assert.deepEqual(run('min', [1, Number.NaN]), [Number.NaN]);
  assert.deepEqual(run('max', [1, Number.NaN]), [1]);
});

test('errors: a value that cannot be scanned, iterated, or keyed', () => {
  fails('min', 5, 'number (5) and number (5) cannot be iterated over');
  fails('max', 'ab', 'string ("ab") and string ("ab") cannot be iterated over');
  fails('min', { b: 1 }, 'object ({"b":1}) and object ({"b":1}) cannot be iterated over');
  fails('min_by(.)', { a: 5 }, 'object ({"a":5}) and array ([[5]]) cannot be iterated over');
  fails('max_by(.)', { a: 5 }, 'object ({"a":5}) and array ([[5]]) cannot be iterated over');
  fails('min_by(.)', 5, 'Cannot iterate over number (5)');
  fails('min_by(.a)', [1], 'Cannot index number with string ("a")');
});
