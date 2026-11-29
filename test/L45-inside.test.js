// L45-inside: inside(b), contains turned round — the input is inside b exactly when b contains it.

import { test } from 'node:test';
import assert from 'node:assert';
import { jq } from '../src/index.js';

const run = (filter, input = null) => [...jq(filter, input)];
const fails = (filter, input, value) => assert.throws(() => run(filter, input), (e) => e.name === 'JqError' && e.value === value);

test('inside is contains with its two sides swapped', () => {
  assert.deepEqual(run('"foo" | inside("foobar")'), [true]);
  assert.deepEqual(run('"foobar" | inside("foo")'), [false]);
  assert.deepEqual(run('"foo" | inside("foo")'), [true]);
  assert.deepEqual(run('[1,2] | inside([1,2,3])'), [true]);
  assert.deepEqual(run('[1,2,3] | inside([1,2])'), [false]);
  assert.deepEqual(run('{"a":1} | inside({"a":1,"b":2})'), [true]);
  assert.deepEqual(run('{"a":1,"b":2} | inside({"a":1})'), [false]);
  assert.deepEqual(run('1 | inside(1)'), [true]);
  assert.deepEqual(run('1 | inside(2)'), [false]);
  assert.deepEqual(run('null | inside(null)'), [true]);
  assert.deepEqual(run('{"a":[1]} | inside({"a":[1,2]})'), [true]);
  assert.deepEqual(run('{"a":1} | inside({"a":"x"})'), [false]);
  assert.deepEqual(run('"foo" | inside("foo","bar")'), [true, false]);
});

test('a kind mismatch raises with the sides swapped, as contains of the swapped pair does', () => {
  fails('1 | inside("foo")', null, 'string ("foo") and number (1) cannot have their containment checked');
  fails('"foo" | inside(1)', null, 'number (1) and string ("foo") cannot have their containment checked');
  fails('{"a":1} | inside(1)', null, 'number (1) and object ({"a":1}) cannot have their containment checked');
  fails('[1] | inside(1)', null, 'number (1) and array ([1]) cannot have their containment checked');
  fails('1 | inside([1])', null, 'array ([1]) and number (1) cannot have their containment checked');
});

test('inside shares contains depth limit', () => {
  // range is L34, not built yet, so the deep value is built by reducing over a flat input array.
  const flat = (n) => Array(n).fill(0);
  assert.deepEqual(run('reduce .[] as $_ ([]; [.]) as $x | $x | inside($x)', flat(10000)), [true]);
  fails('reduce .[] as $_ ([]; [.]) as $x | $x | inside($x)', flat(10001), 'Containment check too deep');
});
