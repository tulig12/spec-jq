// L54-split-join: split(s) on a plain string separator and join(s), with jq's messages for a value of the
// wrong kind.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { jq } from '../src/index.js';

const run = (filter, input) => [...jq(filter, input)];
const fails = (filter, input, value) => assert.throws(() => run(filter, input), (e) => e.name === 'JqError' && e.value === value);

test('split reads a string into its pieces on a plain string', () => {
  assert.deepEqual(run('split(",")', 'a,b,c'), [['a', 'b', 'c']]);
  assert.deepEqual(run('split(", ")', 'a,b, c, d, e,f'), [['a,b', 'c', 'd', 'e,f']]);
  assert.deepEqual(run('split(", ")', ', a,b, c, d, e,f, '), [['', 'a,b', 'c', 'd', 'e,f', '']]);
  assert.deepEqual(run('split(",")', 'a,b,c,d, e,f,g,h'), [['a', 'b', 'c', 'd', ' e', 'f', 'g', 'h']]);
  assert.deepEqual(run('split("aa")', 'aaa'), [['', 'a']]);
  assert.deepEqual(run('split(".")', 'a.b.c'), [['a', 'b', 'c']]);
  assert.deepEqual(run('split(",")', 'abc'), [['abc']]);
  assert.deepEqual(run('split("abc")', 'abc'), [['', '']]);
  assert.deepEqual(run('split(",")', ''), [[]]);
  assert.deepEqual(run('split("")', 'abc'), [['a', 'b', 'c']]);
  assert.deepEqual(run('split("")', 'a😀b'), [['a', '😀', 'b']]);
  assert.deepEqual(run('split("")', ''), [[]]);
  assert.deepEqual(run('split(",", "/")', 'a,b/c'), [['a', 'b/c'], ['a,b', 'c']]);
  assert.deepEqual(run('.[] | split(",")', ['a,b', 'c,d']), [['a', 'b'], ['c', 'd']]);
  assert.deepEqual(run('.[] | split(",")', ['a,b,c,d, e,f,g,h']), [['a', 'b', 'c', 'd', ' e', 'f', 'g', 'h']]);
});

test('split fails on a value that is not a string', () => {
  fails('split(",")', 5, 'split input and separator must be strings');
  fails('split(",")', null, 'split input and separator must be strings');
  fails('split(",")', ['a', 'b'], 'split input and separator must be strings');
  fails('split(",")', { a: 'b' }, 'split input and separator must be strings');
  fails('split(5)', 'a,b', 'split input and separator must be strings');
  fails('split(5)', '', 'split input and separator must be strings');
  fails('split(null)', 'a,b', 'split input and separator must be strings');
  fails('split(",")', true, 'split input and separator must be strings');
});

test('join reads the elements of an array or object into one string', () => {
  assert.deepEqual(run('join(",")', ['a', 'b', 'c', 'd']), ['a,b,c,d']);
  assert.deepEqual(run('join(",", "/")', ['a', 'b', 'c', 'd']), ['a,b,c,d', 'a/b/c/d']);
  assert.deepEqual(run('join(",")', ['1', 2, true, false, 3.4]), ['1,2,true,false,3.4']);
  assert.deepEqual(run('join(",")', []), ['']);
  assert.deepEqual(run('join(",")', [null]), ['']);
  assert.deepEqual(run('join(",")', [null, null]), [',']);
  assert.deepEqual(run('join(",")', [null, null, null]), [',,']);
  assert.deepEqual(run('join(",")', ['a', null]), ['a,']);
  assert.deepEqual(run('join(",")', [null, 'a']), [',a']);
  assert.deepEqual(run('join(",")', [true]), ['true']);
  assert.deepEqual(run('join(",")', [1]), ['1']);
  assert.deepEqual(run('join("")', ['a', 'b']), ['ab']);
  assert.deepEqual(run('join(null)', ['a', 'b']), ['ab']);
  assert.deepEqual(run('join(",")', { a: 'x', b: 'y' }), ['x,y']);
  assert.deepEqual(run('join(",")', { a: 1, b: 2 }), ['1,2']);
  assert.deepEqual(run('.[] | join(",")', [[], [null], [null, null], [null, null, null]]), ['', '', ',', ',,']);
  assert.deepEqual(run('.[] | join(",")', [['a', null], [null, 'a']]), ['a,', ',a']);
  assert.deepEqual(run('.[] | join("a")', [[], [''], ['', ''], ['', '', '']]), ['', '', 'a', 'aa']);
});

test('join fails where add fails', () => {
  fails('join(",")', 5, 'Cannot iterate over number (5)');
  fails('join(",")', 'x', 'Cannot iterate over string ("x")');
  fails('join(",")', null, 'Cannot iterate over null (null)');
  fails('join(5)', ['a', 'b'], 'string ("a") and number (5) cannot be added');
  fails('join(",")', [[1]], 'string ("") and array ([1]) cannot be added');
  fails('join(",")', ['x', [1]], 'string ("x,") and array ([1]) cannot be added');
  assert.deepEqual(run('try join(",") catch .', ['1', '2', { a: { b: { c: 33 } } }]),
    ['string ("1,2,") and object ({"a":{"b":{"c":33}}}) cannot be added']);
  assert.deepEqual(run('try join(",") catch .', ['1', '2', [3, 4, 5]]),
    ['string ("1,2,") and array ([3,4,5]) cannot be added']);
});
