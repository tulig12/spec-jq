import assert from 'node:assert/strict';
import test from 'node:test';
import { compile } from '../src/compile.js';
import { jq, JqError } from '../src/index.js';
import { Env } from '../src/core/env.js';
import { getPath, pathsOf } from '../src/eval/paths.js';

function outputs(filter, input = null) {
  return JSON.parse(JSON.stringify([...jq(filter, input)]));
}

function runtime(message) {
  return (error) => error instanceof JqError && error.value === message;
}

test('path follows access, slices and iteration, in order', () => {
  assert.deepEqual(outputs('path(.)', { a: 1 }), [[]]);
  assert.deepEqual(outputs('path(.a)', { a: 1 }), [['a']]);
  assert.deepEqual(outputs('path(.a.b)', { a: { b: 2 } }), [['a', 'b']]);
  assert.deepEqual(outputs('path(.a[0])', { a: [10, 20] }), [['a', 0]]);
  assert.deepEqual(outputs('path(.a[0:1])', { a: [10, 20] }), [['a', { start: 0, end: 1 }]]);
  assert.deepEqual(outputs('path(.[1:])', [1, 2, 3]), [[{ start: 1, end: null }]]);
  assert.deepEqual(outputs('path(.[:2])', [1, 2, 3]), [[{ start: null, end: 2 }]]);
  assert.deepEqual(outputs('path(.a[])', { a: [10, 20] }), [['a', 0], ['a', 1]]);
  assert.deepEqual(outputs('path(.[])', [1, 2]), [[0], [1]]);
  assert.deepEqual(outputs('path(.[])', { a: 1, b: 2 }), [['a'], ['b']]);
  assert.deepEqual(outputs('path(.a, .b)', { a: 1, b: 2 }), [['a'], ['b']]);
  assert.deepEqual(outputs('path(.a | .b)', { a: { b: 2 } }), [['a', 'b']]);
  assert.deepEqual(outputs('path(.a[0,1])', { a: [10, 20] }), [['a', 0], ['a', 1]]);
  assert.deepEqual(outputs('path(.[0] | .[1])', [[5]]), [[0, 1]]);
  assert.deepEqual(outputs('path(.a | .[] | .b)', { a: [{ b: 1 }, { b: 2 }] }), [['a', 0, 'b'], ['a', 1, 'b']]);
  assert.deepEqual(outputs('path(.a[0])', { a: null }), [['a', 0]]);
  assert.deepEqual(outputs('path(.a[0])', {}), [['a', 0]]);
  assert.deepEqual(outputs('path(.a | .)', { a: 1 }), [['a']]);
  assert.deepEqual(outputs('path(.[1:2] | .[0])', [1, 2, 3]), [[{ start: 1, end: 2 }, 0]]);
  assert.deepEqual(outputs('path(.a[path(.b)[0]])', { a: { b: 0 } }), [['a', 'b']]);
});

test('path raises on a result that is no path, after the paths before it', () => {
  assert.throws(() => outputs('path(1)', null), runtime('Invalid path expression with result 1'));
  assert.throws(() => outputs('path(.a + 1)', { a: 1 }), runtime('Invalid path expression with result 2'));
  assert.throws(() => outputs('path([.a])', { a: 1 }), runtime('Invalid path expression with result [1]'));
  assert.throws(() => outputs('path({a: .a})', { a: 1 }), runtime('Invalid path expression with result {"a":1}'));
  assert.throws(() => outputs('path(path(.a))', { a: 1 }), runtime('Invalid path expression with result ["a"]'));
  assert.throws(() => outputs('path(paths)', { a: 1 }), runtime('Invalid path expression with result ["a"]'));
  const it = jq('path(.a, 1)', { a: 1 });
  assert.deepEqual(it.next().value, ['a']);
  assert.throws(() => it.next(), runtime('Invalid path expression with result 1'));
});

test('a non-path reaching an index or an iteration raises, optional or not', () => {
  assert.throws(() => outputs('path(1 | .a)', null), runtime('Invalid path expression near attempt to access element "a" of 1'));
  assert.throws(() => outputs('path(1 | .a?)', null), runtime('Invalid path expression near attempt to access element "a" of 1'));
  assert.throws(() => outputs('path(1 | .[0:1])', null), runtime('Invalid path expression near attempt to access element {"start":0,"end":1} of 1'));
  assert.throws(() => outputs('path(1 | .[0:1]?)', null), runtime('Invalid path expression near attempt to access element {"start":0,"end":1} of 1'));
  assert.throws(() => outputs('path(1 | .[]?)', null), runtime('Invalid path expression near attempt to iterate through 1'));
  assert.throws(() => outputs('path(.a | map(select(.b == 0)) | .[0])', { a: [{ b: 0 }] }), runtime('Invalid path expression near attempt to access element 0 of [{"b":0}]'));
  assert.throws(() => outputs('path(.a | map(select(.b == 0)) | .c)', { a: [{ b: 0 }] }), runtime('Invalid path expression near attempt to access element "c" of [{"b":0}]'));
  assert.throws(() => outputs('path(.a | map(select(.b == 0)) | .[])', { a: [{ b: 0 }] }), runtime('Invalid path expression near attempt to iterate through [{"b":0}]'));
  assert.throws(() => outputs('path(.a | map(select(.b == 0)))', { a: [{ b: 0 }] }), runtime('Invalid path expression with result [{"b":0}]'));
});

test('an optional step swallows only its own error', () => {
  assert.deepEqual(outputs('path(.a?)', 1), []);
  assert.deepEqual(outputs('path(.[]?)', 1), []);
  assert.deepEqual(outputs('path(.[0:1]?)', 1), []);
  assert.deepEqual(outputs('path(.a[0]?)', { a: 1 }), []);
  assert.deepEqual(outputs('path(.a | .b?)', { a: 1 }), []);
  assert.deepEqual(outputs('path(.a?)', { a: 1 }), [['a']]);
  assert.deepEqual(outputs('path(.a | .b?)', { a: { b: 2 } }), [['a', 'b']]);
  assert.throws(() => outputs('path(.a)', 1), runtime('Cannot index number with string ("a")'));
  assert.throws(() => outputs('path(.a)', 'x'), runtime('Cannot index string with string ("a")'));
  assert.throws(() => outputs('path(.[0])', 'ab'), runtime('Cannot index string with number (0)'));
  assert.deepEqual(outputs('path(.[0:1])', 'ab'), [[{ start: 0, end: 1 }]]);
  assert.throws(() => outputs('path(.[error("e")])', { a: 1 }), runtime('e'));
});

test('a fresh number or string never keeps the path; null, true and false do when they are the input', () => {
  assert.deepEqual(outputs('path(null)', null), [[]]);
  assert.deepEqual(outputs('path(true)', true), [[]]);
  assert.deepEqual(outputs('path(false)', false), [[]]);
  assert.throws(() => outputs('path(1)', 1), runtime('Invalid path expression with result 1'));
  assert.throws(() => outputs('path(0)', 0), runtime('Invalid path expression with result 0'));
  assert.throws(() => outputs('path("a")', 'a'), runtime('Invalid path expression with result "a"'));
  assert.throws(() => outputs('path(1 + 0)', 1), runtime('Invalid path expression with result 1'));
  assert.throws(() => outputs('path(. + 0)', 1), runtime('Invalid path expression with result 1'));
  assert.throws(() => outputs('path("\\(.)")', 'a'), runtime('Invalid path expression with result "a"'));
  assert.throws(() => outputs('path(.a | 1)', { a: 1 }), runtime('Invalid path expression with result 1'));
  assert.throws(() => outputs('path(.a | null)', { a: 1 }), runtime('Invalid path expression with result null'));
  assert.deepEqual(outputs('path(.a | true)', { a: true }), [['a']]);
  assert.deepEqual(outputs('path(.[0] | null)', [null]), [[0]]);
  assert.deepEqual(outputs('path(.a | .b | null)', { a: { b: null } }), [['a', 'b']]);
  assert.deepEqual(outputs('path(. == true)', true), [[]]);
  assert.deepEqual(outputs('path(. and true)', true), [[]]);
  assert.deepEqual(outputs('path(1 < 2)', true), [[]]);
  assert.throws(() => outputs('path(.a | . == 1)', { a: 1 }), runtime('Invalid path expression with result true'));
  assert.throws(() => outputs('path(type)', 'string'), runtime('Invalid path expression with result "string"'));
  assert.throws(() => outputs('path([])', []), runtime('Invalid path expression with result []'));
  assert.throws(() => outputs('path({})', {}), runtime('Invalid path expression with result {}'));
});

test('calls in path mode run their bodies there; flow-through builtins keep the path', () => {
  assert.deepEqual(outputs('def f: .a; path(f)', { a: 1 }), [['a']]);
  assert.deepEqual(outputs('def f(g): g; path(f(.a))', { a: 1 }), [['a']]);
  assert.deepEqual(outputs('def f(g): g | .b; path(f(.a))', { a: { b: 2 } }), [['a', 'b']]);
  assert.deepEqual(outputs('path(def f: .a; f)', { a: 1 }), [['a']]);
  assert.deepEqual(outputs('path(.[] | select(.>3))', [1, 5, 3]), [[1]]);
  assert.deepEqual(outputs('path(.a | select(.))', { a: 1 }), [['a']]);
  assert.deepEqual(outputs('path(select(.a))', { a: 1 }), [[]]);
  assert.deepEqual(outputs('path(.a | select(1))', { a: 1 }), [['a']]);
  assert.deepEqual(outputs('path(select(.))', 1), [[]]);
  assert.throws(() => outputs('path(1 | select(.))', 1), runtime('Invalid path expression with result 1'));
  assert.throws(() => outputs('path(length)', { a: 1 }), runtime('Invalid path expression with result 1'));
  assert.throws(() => outputs('path(min)', [1, 5]), runtime('Invalid path expression with result 1'));
  assert.throws(() => outputs('path(type)', 'string'), runtime('Invalid path expression with result "string"'));
});

test('as binds in value mode and its body runs in path mode on the enclosing pair', () => {
  assert.deepEqual(outputs('path(.a as $x | .)', { a: 1 }), [[]]);
  assert.deepEqual(outputs('path(.a as $x | .a)', { a: 1 }), [['a']]);
  assert.deepEqual(outputs('path(.a as $x | .b)', { a: 1, b: 2 }), [['b']]);
  assert.deepEqual(outputs('path(.a | . as $x | $x)', { a: 1 }), [['a']]);
  assert.throws(() => outputs('path(.a as $x | $x)', { a: 1 }), runtime('Invalid path expression with result 1'));
  assert.throws(() => outputs('path(.a as $x | $x.b)', { a: { b: 2 } }), runtime('Invalid path expression near attempt to access element "b" of {"b":2}'));
  assert.deepEqual(outputs('path((1 | .a?) as $x | .)', null), []);
});

test('getpath reads a path, and in path mode stands on the path it is given', () => {
  assert.deepEqual(outputs('getpath(["a"])', { a: 1 }), [1]);
  assert.deepEqual(outputs('getpath([])', { a: 1 }), [{ a: 1 }]);
  assert.deepEqual(outputs('getpath(["a","b"])', { a: { b: 2 } }), [2]);
  assert.deepEqual(outputs('getpath(["x"])', { a: 1 }), [null]);
  assert.deepEqual(outputs('getpath(["a",0])', { a: [5] }), [5]);
  assert.deepEqual(outputs('getpath([{"start":0,"end":1}])', [10, 20]), [[10]]);
  assert.deepEqual(outputs('getpath(["a", {"start":0,"end":1}])', { a: 'xy' }), ['x']);
  assert.deepEqual(outputs('getpath([1.5])', [10, 20]), [20]);
  assert.deepEqual(outputs('getpath([-1])', [10, 20]), [20]);
  assert.deepEqual(outputs('getpath(["a", "b"])', { a: null }), [null]);
  assert.throws(() => outputs('getpath("a")', { a: 1 }), runtime('Path must be specified as an array'));
  assert.throws(() => outputs('getpath([null])', { a: 1 }), runtime('Cannot index object with null (null)'));
  assert.throws(() => outputs('getpath([{}])', [1]), runtime('Array/string slice indices must be integers'));
  assert.deepEqual(outputs('path(getpath(["a"]))', { a: 1 }), [['a']]);
  assert.deepEqual(outputs('path(getpath(["a","b"]))', { a: { b: 2 } }), [['a', 'b']]);
  assert.deepEqual(outputs('path(getpath([]))', { a: 1 }), [[]]);
  assert.deepEqual(outputs('path(getpath(["x"]))', { a: 1 }), [['x']]);
  assert.deepEqual(outputs('path(.a | getpath(["b"]))', { a: { b: 2 } }), [['a', 'b']]);
  assert.deepEqual(outputs('path(.a | getpath(["x"]))', { a: { b: 2 } }), [['a', 'x']]);
  assert.deepEqual(outputs('path(.a | getpath([]))', { a: 1 }), [['a']]);
  assert.deepEqual(outputs('path(getpath(["a"]) | getpath(["b"]))', { a: { b: 2 } }), [['a', 'b']]);
  assert.deepEqual(outputs('path(getpath(["a"]) | .b)', { a: { b: 2 } }), [['a', 'b']]);
  assert.deepEqual(outputs('path(.a | getpath(["b","c"]))', { a: { b: { c: 3 } } }), [['a', 'b', 'c']]);
  assert.throws(() => outputs('path(1 | getpath([]))', null), runtime('Invalid path expression with result 1'));
  assert.throws(() => outputs('path(1 | getpath(["a"]))', null), runtime('Cannot index number with string ("a")'));
  assert.throws(() => outputs('path(1 | getpath([]) | .a)', null), runtime('Invalid path expression near attempt to access element "a" of 1'));
  assert.throws(() => outputs('path(.a | getpath(["b"]))', { a: 1 }), runtime('Cannot index number with string ("b")'));
});

test('paths lists every path but the root, pre-order, containers included', () => {
  assert.deepEqual(outputs('paths', { a: 1, b: [2, 3] }), [['a'], ['b'], ['b', 0], ['b', 1]]);
  assert.deepEqual(outputs('paths', { a: { b: 1 } }), [['a'], ['a', 'b']]);
  assert.deepEqual(outputs('paths', [1, [2]]), [[0], [1], [1, 0]]);
  assert.deepEqual(outputs('paths', { a: [1, { b: 2 }] }), [['a'], ['a', 0], ['a', 1], ['a', 1, 'b']]);
  assert.deepEqual(outputs('[paths]', [1, [[], { a: 2 }]]), [[[0], [1], [1, 0], [1, 1], [1, 1, 'a']]]);
  assert.deepEqual(outputs('paths', 1), []);
  assert.deepEqual(outputs('paths', {}), []);
  assert.deepEqual(outputs('paths', []), []);
  assert.deepEqual(outputs('paths', 's'), []);
  assert.deepEqual(outputs('paths', null), []);
});

test('paths(f) yields a path once for each truthy output of f on the value there', () => {
  assert.deepEqual(outputs('paths(.)', { a: 1 }), [['a']]);
  assert.deepEqual(outputs('paths(.)', [1, 2]), [[0], [1]]);
  assert.deepEqual(outputs('paths(1)', { x: 1 }), [['x']]);
  assert.deepEqual(outputs('paths(true)', { x: 1 }), [['x']]);
  assert.deepEqual(outputs('paths(1, 2)', { x: 1 }), [['x'], ['x']]);
  assert.deepEqual(outputs('paths(., .)', [1, 2]), [[0], [0], [1], [1]]);
  assert.deepEqual(outputs('paths((false, 1))', { x: 1 }), [['x']]);
  assert.deepEqual(outputs('paths((empty, 1))', { x: 1 }), [['x']]);
  assert.deepEqual(outputs('paths(empty)', { x: 1 }), []);
  assert.deepEqual(outputs('paths(false)', { x: 1 }), []);
  assert.deepEqual(outputs('paths(scalars)', { a: 1, b: [2] }), [['a'], ['b', 0]]);
  const pathsB = jq('paths(.b)', { a: { b: 1 } });
  assert.deepEqual(pathsB.next().value, ['a']);
  assert.throws(() => pathsB.next(), runtime('Cannot index number with string ("b")'));
  assert.throws(() => outputs('paths(.a)', { a: 1 }), runtime('Cannot index number with string ("a")'));
  assert.throws(() => outputs('paths(.[0])', [10, 20]), runtime('Cannot index number with number (0)'));
  assert.throws(() => outputs('paths(.a | .b)', { a: { b: { c: 3 } } }), runtime('Cannot index number with string ("a")'));
  assert.throws(() => outputs('paths((1, error("e")))', { x: 1 }), runtime('e'));
  assert.throws(() => outputs('paths((error("e")))', { x: 1 }), runtime('e'));
});

test('getPath and pathsOf answer directly', () => {
  assert.deepEqual(getPath({ a: [5] }, ['a', 0]), 5);
  assert.deepEqual(getPath({ a: 1 }, ['x']), null);
  assert.throws(() => getPath({ a: 1 }, 'a'), runtime('Path must be specified as an array'));
  const node = compile('.a.b');
  assert.deepEqual(pathsOf(node, { a: { b: 2 } }, Env.empty()), [['a', 'b']]);
  assert.throws(() => pathsOf(compile('1'), 1, Env.empty()), runtime('Invalid path expression with result 1'));
});
