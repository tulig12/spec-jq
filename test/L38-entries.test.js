// L38-entries + L39-with-entries: to_entries, from_entries and with_entries(f).

import { test } from 'node:test';
import assert from 'node:assert';
import { jq } from '../src/index.js';

const run = (filter, input) => [...jq(filter, input)];
const fails = (filter, input, value) => assert.throws(() => run(filter, input), (e) => e.name === 'JqError' && e.value === value);

test('to_entries pairs objects in key order and arrays by index', () => {
  assert.deepEqual(run('to_entries', { a: 1, b: 2 }), [[{ key: 'a', value: 1 }, { key: 'b', value: 2 }]]);
  assert.deepEqual(run('to_entries', { b: 2, a: 1 }), [[{ key: 'b', value: 2 }, { key: 'a', value: 1 }]]);
  assert.deepEqual(run('to_entries', [10, 20]), [[{ key: 0, value: 10 }, { key: 1, value: 20 }]]);
  assert.deepEqual(run('to_entries', []), [[]]);
  assert.deepEqual(run('to_entries', {}), [[]]);
  assert.deepEqual(run('to_entries', { a: { x: 1 } }), [[{ key: 'a', value: { x: 1 } }]]);
  assert.deepEqual(run('to_entries', { a: null }), [[{ key: 'a', value: null }]]);
});

test('to_entries errors on anything else', () => {
  fails('to_entries', 1, 'number (1) has no keys');
  fails('to_entries', 'x', 'string ("x") has no keys');
  fails('to_entries', null, 'null (null) has no keys');
  fails('to_entries', true, 'boolean (true) has no keys');
});

test('from_entries builds objects, later keys replace earlier ones', () => {
  assert.deepEqual(run('from_entries', [{ key: 'a', value: 1 }, { key: 'b', value: 2 }]), [{ a: 1, b: 2 }]);
  assert.deepEqual(run('from_entries', [{ key: 'a', value: 1 }, { key: 'a', value: 2 }]), [{ a: 2 }]);
  assert.deepEqual(run('from_entries', []), [{}]);
  assert.deepEqual(run('from_entries', {}), [{}]);
  assert.deepEqual(run('from_entries', [{ key: 'b', value: 1 }, { key: 'a', value: 2 }]), [{ b: 1, a: 2 }]);
  assert.deepEqual(run('from_entries', [{ key: '', value: 1 }]), [{ '': 1 }]);
});

test('from_entries reads key from key, Key, name or Name and value from value or Value', () => {
  assert.deepEqual(
    run('from_entries', [{ key: 'a', value: 1 }, { Key: 'b', Value: 2 }, { name: 'c', value: 3 }, { Name: 'd', Value: 4 }]),
    [{ a: 1, b: 2, c: 3, d: 4 }],
  );
  assert.deepEqual(run('from_entries', [{ name: 'a', value: 1 }]), [{ a: 1 }]);
  assert.deepEqual(run('from_entries', [{ Key: 'a', Value: 1 }]), [{ a: 1 }]);
  assert.deepEqual(run('from_entries', [{ key: 'a' }]), [{ a: null }]);
  assert.deepEqual(run('from_entries', [{ key: 'a', Value: 9 }]), [{ a: 9 }]);
  assert.deepEqual(run('from_entries', [{ key: 'a', value: 9, Value: 1 }]), [{ a: 9 }]);
  assert.deepEqual(run('from_entries', [{ key: 'a', value: false, Value: 9 }]), [{ a: false }]);
  assert.deepEqual(run('from_entries', [{ key: 'a', value: null, Value: 9 }]), [{ a: null }]);
  assert.deepEqual(run('from_entries', [{ key: 'a', value: 0 }]), [{ a: 0 }]);
  assert.deepEqual(run('from_entries', [{ key: false, Key: 'b', value: 1 }]), [{ b: 1 }]);
  assert.deepEqual(run('from_entries', [{ key: null, Key: 'b', value: 1 }]), [{ b: 1 }]);
  assert.deepEqual(run('from_entries', [{ Key: null, name: 'b', value: 1 }]), [{ b: 1 }]);
  assert.deepEqual(run('from_entries', [{ key: false, Key: false, name: false, Name: 'b', value: 1 }]), [{ b: 1 }]);
  assert.deepEqual(run('from_entries', [{ key: 'a', value: 1, extra: 9 }]), [{ a: 1 }]);
});

test('from_entries errors: non-string keys, bad elements, non-iterables', () => {
  fails('from_entries', [{ k: 'a', v: 1 }], 'Cannot use null (null) as object key');
  fails('from_entries', [{ value: 1 }], 'Cannot use null (null) as object key');
  fails('from_entries', [{ key: 1, value: 2 }], 'Cannot use number (1) as object key');
  fails('from_entries', [{ key: 0, value: 2 }], 'Cannot use number (0) as object key');
  fails('from_entries', [{ key: null, value: 2 }], 'Cannot use null (null) as object key');
  fails('from_entries', [{ key: true, value: 2 }], 'Cannot use boolean (true) as object key');
  fails('from_entries', [{ key: ['a'], value: 2 }], 'Cannot use array (["a"]) as object key');
  fails('from_entries', [{ key: false, Key: false, name: false, Name: false, value: 1 }], 'Cannot use boolean (false) as object key');
  fails('from_entries', [1, 2], 'Cannot index number with string ("key")');
  fails('from_entries', [['a']], 'Cannot index array with string ("key")');
  fails('from_entries', [{ key: 'a', value: 1 }, null], 'Cannot use null (null) as object key');
  fails('from_entries', 1, 'Cannot iterate over number (1)');
  fails('from_entries', 'x', 'Cannot iterate over string ("x")');
  fails('from_entries', null, 'Cannot iterate over null (null)');
  fails('from_entries', { a: 1 }, 'Cannot index number with string ("key")');
});

test('with_entries maps over entries and builds back', () => {
  assert.deepEqual(run('with_entries({key: ("KEY_" + .key), value: .value})', { a: 1, b: 2 }), [{ KEY_a: 1, KEY_b: 2 }]);
  assert.deepEqual(run('with_entries({key: .key, value: (.value + 10)})', { a: 1, b: 2 }), [{ a: 11, b: 12 }]);
  assert.deepEqual(run('with_entries({key: (.key + "x"), value: .value})', { a: 1 }), [{ ax: 1 }]);
  assert.deepEqual(run('with_entries(if .key == "a" then {key: .key, value: 5} else . end)', { a: 1 }), [{ a: 5 }]);
  assert.deepEqual(run('with_entries({key: "b", value: .value})', { a: 1 }), [{ b: 1 }]);
  assert.deepEqual(run('with_entries(empty)', { a: 1 }), [{}]);
  assert.deepEqual(run('with_entries(., .)', { a: 1 }), [{ a: 1 }]);
  assert.deepEqual(run('with_entries(.)', {}), [{}]);
  assert.deepEqual(run('with_entries(.)', []), [{}]);
});

test('with_entries errors propagate from to_entries, f and from_entries', () => {
  fails('with_entries(.)', 1, 'number (1) has no keys');
  fails('with_entries(error("boom"))', { a: 1 }, 'boom');
  fails('with_entries(.key)', { a: 1 }, 'Cannot index string with string ("key")');
  fails('with_entries(.)', [1, 2], 'Cannot use number (0) as object key');
});

test('round trip: to_entries then from_entries', () => {
  assert.deepEqual(run('to_entries | from_entries', { b: 2, a: 1 }), [{ b: 2, a: 1 }]);
  assert.deepEqual(run('to_entries | from_entries', {}), [{}]);
});
