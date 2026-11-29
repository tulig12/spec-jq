// L44-contains: contains(b), substring on strings and recursive on arrays and objects.

import { test } from 'node:test';
import assert from 'node:assert';
import { jq } from '../src/index.js';

const run = (filter, input = null) => [...jq(filter, input)];
const fails = (filter, input, value) => assert.throws(() => run(filter, input), (e) => e.name === 'JqError' && e.value === value);

test('strings: substring, including embedded NULs (jq.test containment operator)', () => {
  assert.deepEqual(run('[("foo" | contains("foo")), ("foobar" | contains("foo")), ("foo" | contains("foobar"))]'), [[true, true, false]]);
  assert.deepEqual(run('[contains(""), contains("\\u0000")]', '\u0000'), [[true, true]]);
  assert.deepEqual(run('[contains(""), contains("a"), contains("ab"), contains("c"), contains("d")]', 'ab\u0000cd'), [[true, true, true, true, true]]);
  assert.deepEqual(run('[contains("cd"), contains("b\\u0000"), contains("ab\\u0000")]', 'ab\u0000cd'), [[true, true, true]]);
  assert.deepEqual(run('[contains("b\\u0000c"), contains("b\\u0000cd"), contains("b\\u0000cd")]', 'ab\u0000cd'), [[true, true, true]]);
  assert.deepEqual(run('[contains("@"), contains("\\u0000@"), contains("\\u0000what")]', 'ab\u0000cd'), [[false, false, false]]);
  assert.deepEqual(run('"abc" | contains("")'), [true]);
  assert.deepEqual(run('"abc" | contains("abcd")'), [false]);
});

test('arrays: every needle element contained in some element, recursively (jq.test)', () => {
  assert.deepEqual(run('map(.[1] as $needle | .[0] | contains($needle))', [[[], []], [[1, 2, 3], [1, 2]], [[1, 2, 3], [3, 1]], [[1, 2, 3], [4]], [[1, 2, 3], [1, 4]]]), [[true, true, true, false, false]]);
  assert.deepEqual(run('map(.[1] as $needle | .[0] | contains($needle))', [[['foobar', 'foobaz'], ['baz', 'bar']], [['foobar', 'foobaz'], ['foo']], [['foobar', 'foobaz'], ['blap']]]), [[true, true, false]]);
  assert.deepEqual(run('[] | contains([])'), [true]);
  assert.deepEqual(run('[[]] | contains([[]])'), [true]);
  assert.deepEqual(run('[[1,2],[3,4]] | contains([[2]])'), [true]);
  assert.deepEqual(run('[[1,2]] | contains([[3]])'), [false]);
  assert.deepEqual(run('[1,[2]] | contains([[2]])'), [true]);
  assert.deepEqual(run('[1,"a"] | contains(["a"])'), [true]);
  assert.deepEqual(run('[{"a":1},5] | contains([{"a":1}])'), [true]);
  assert.deepEqual(run('[1,2,3] | contains([2,1])'), [true]);
  assert.deepEqual(run('[true] | contains([true])'), [true]);
  assert.deepEqual(run('[null] | contains([null])'), [true]);
});

test('objects: every needle key present with a containing value (jq.test)', () => {
  assert.deepEqual(run('[({foo: 12, bar:13} | contains({foo: 12})), ({foo: 12} | contains({})), ({foo: 12, bar:13} | contains({baz:14}))]'), [[true, true, false]]);
  assert.deepEqual(run('{foo: {baz: 12, blap: {bar: 13}}, bar: 14} | contains({bar: 14, foo: {blap: {}}})'), [true]);
  assert.deepEqual(run('{foo: {baz: 12, blap: {bar: 13}}, bar: 14} | contains({bar: 14, foo: {blap: {bar: 14}}})'), [false]);
  assert.deepEqual(run('{} | contains({})'), [true]);
  assert.deepEqual(run('{"a":{"b":1}} | contains({"a":{}})'), [true]);
  assert.deepEqual(run('{"a":{"b":1}} | contains({"a":{"b":1,"c":2}})'), [false]);
  assert.deepEqual(run('{"a":1,"b":2} | contains({"b":2,"a":1})'), [true]);
});

test('two values of the same other kind compare by ==', () => {
  assert.deepEqual(run('1 | contains(1)'), [true]);
  assert.deepEqual(run('1 | contains(2)'), [false]);
  assert.deepEqual(run('1 | contains(1.0)'), [true]);
  assert.deepEqual(run('0 | contains(-0)'), [true]);
  assert.deepEqual(run('null | contains(null)'), [true]);
  assert.deepEqual(run('true | contains(true)'), [true]);
  assert.deepEqual(run('false | contains(false)'), [true]);
});

test('true and false are different kinds in jq, so mixing them is a mismatch (verified)', () => {
  fails('true | contains(false)', null, 'boolean (true) and boolean (false) cannot have their containment checked');
  fails('false | contains(true)', null, 'boolean (false) and boolean (true) cannot have their containment checked');
  fails('null | contains(false)', null, 'null (null) and boolean (false) cannot have their containment checked');
  fails('false | contains(null)', null, 'boolean (false) and null (null) cannot have their containment checked');
  fails('0 | contains(false)', null, 'number (0) and boolean (false) cannot have their containment checked');
  // deep inside the recursion the same mismatch is simply not contained
  assert.deepEqual(run('{"a":true} | contains({"a":false})'), [false]);
  assert.deepEqual(run('{"a":false} | contains({"a":false})'), [true]);
});

test('a kind mismatch at the outermost call raises jq 1.8.2s error (verified against the binary)', () => {
  fails('1 | contains("a")', null, 'number (1) and string ("a") cannot have their containment checked');
  fails('1 | contains([1])', null, 'number (1) and array ([1]) cannot have their containment checked');
  fails('1 | contains({a:1})', null, 'number (1) and object ({"a":1}) cannot have their containment checked');
  fails('null | contains(0)', null, 'null (null) and number (0) cannot have their containment checked');
  fails('true | contains(1)', null, 'boolean (true) and number (1) cannot have their containment checked');
  fails('"a" | contains(1)', null, 'string ("a") and number (1) cannot have their containment checked');
  fails('"a" | contains(null)', null, 'string ("a") and null (null) cannot have their containment checked');
  fails('[1,2] | contains(1)', null, 'array ([1,2]) and number (1) cannot have their containment checked');
  fails('[1,2] | contains("a")', null, 'array ([1,2]) and string ("a") cannot have their containment checked');
  fails('{"a":1} | contains(1)', null, 'object ({"a":1}) and number (1) cannot have their containment checked');
  fails('{"a":1} | contains([1])', null, 'object ({"a":1}) and array ([1]) cannot have their containment checked');
  fails('[] | contains(1)', null, 'array ([]) and number (1) cannot have their containment checked');
  fails('{} | contains(1)', null, 'object ({}) and number (1) cannot have their containment checked');
});

test('a kind mismatch deep inside the recursion is simply not contained, never an error', () => {
  assert.deepEqual(run('{"a":[1]} | contains({"a":1})'), [false]);
  assert.deepEqual(run('{"a":"x"} | contains({"a":1})'), [false]);
  assert.deepEqual(run('{"a":1} | contains({"a":"x"})'), [false]);
  assert.deepEqual(run('{"a":1} | contains({"a":[1]})'), [false]);
  assert.deepEqual(run('[[1]] | contains([[2]])'), [false]);
  assert.deepEqual(run('[[1]] | contains([1])'), [false]);
  assert.deepEqual(run('[[1]] | contains(["x"])'), [false]);
  // the check carries on past a mismatching element to the next one
  assert.deepEqual(run('[1, [2]] | contains([[2]])'), [true]);
});

test('an argument with several outputs runs once per output', () => {
  assert.deepEqual(run('"foobar" | contains("foo","bar")'), [true, true]);
  assert.deepEqual(run('"foobar" | contains("foo","baz")'), [true, false]);
});

test('the depth limit (jq.test CVE-2026-40612): 10000 nests pass, 10001 raise', () => {
  // range is L34, not built yet, so the deep value is built by reducing over a flat input array —
  // the same shape the desk's own cases use (reduce over a stream), through the public API.
  const flat = (n) => Array(n).fill(0);
  assert.deepEqual(run('reduce .[] as $_ ([]; [.]) | contains([[]])', flat(10000)), [true]);
  assert.deepEqual(run('try (reduce .[] as $_ ([]; [.]) as $x | $x | contains($x)) catch .', flat(10001)), ['Containment check too deep']);
  assert.deepEqual(run('reduce .[] as $_ ([]; [.]) as $x | $x | contains($x)', flat(10000)), [true]);
  fails('reduce .[] as $_ ([]; [.]) as $x | $x | contains($x)', flat(10001), 'Containment check too deep');
  assert.deepEqual(run('reduce .[] as $_ ([1]; [.]) as $x | $x | contains($x)', flat(9999)), [true]);
  fails('reduce .[] as $_ ([1]; [.]) as $x | $x | contains($x)', flat(10000), 'Containment check too deep');
  assert.deepEqual(run('reduce .[] as $_ ({}; {a:.}) as $x | $x | contains($x)', flat(10000)), [true]);
  fails('reduce .[] as $_ ({}; {a:.}) as $x | $x | contains($x)', flat(10001), 'Containment check too deep');
  // a shallow needle against a deep input never recurses deep
  assert.deepEqual(run('reduce .[] as $_ ([]; [.]) | contains([[]])', flat(10001)), [true]);
  // the all() short-circuit: a first needle element that is missing ends the check before the deep one
  assert.deepEqual(run('reduce .[] as $_ ([]; [.]) as $x | $x | contains([999, $x])', flat(10001)), [false]);
});
