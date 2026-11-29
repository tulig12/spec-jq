// L49-fromjson: fromjson, jq's JSON text parser and its messages. It reads one JSON value from a string,
// raising jq's own error, letter for letter, for a text that is not one. The deep and long cases live in
// the differential harness (diff-singles.mjs), not here.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { jq } from '../src/index.js';

const run = (filter, input) => [...jq(filter, input)];
const out = (filter, input) => JSON.stringify(run(filter, input));
const fails = (filter, input, value) => assert.throws(() => run(filter, input), (e) => e.name === 'JqError' && e.value === value);

test('reads values', () => {
  assert.deepEqual(run('fromjson', '1'), [1]);
  assert.deepEqual(run('fromjson', '-0'), [-0]);
  assert.deepEqual(run('fromjson', '1.5e-3'), [0.0015]);
  assert.deepEqual(run('fromjson', '.5'), [0.5]);
  assert.deepEqual(run('fromjson', '01'), [1]);
  assert.deepEqual(run('fromjson', 'true'), [true]);
  assert.deepEqual(run('fromjson', 'null'), [null]);
  assert.deepEqual(run('fromjson', '"hello"'), ['hello']);
  assert.deepEqual(run('fromjson', '""'), ['']);
  assert.deepEqual(run('fromjson', '"\\uD83D\\uDE00"'), ['\uD83D\uDE00']);
  assert.deepEqual(run('fromjson', '"\\uDC00"'), ['\uFFFD']);
  assert.deepEqual(run('fromjson', '[1, 2]'), [[1, 2]]);
  assert.deepEqual(run('fromjson', '[]'), [[]]);
  assert.equal(out('fromjson', '{"a":1,"b":2}'), '[{"a":1,"b":2}]');
  assert.equal(out('fromjson', '{"b":1,"a":2,"b":3}'), '[{"b":3,"a":2}]');
  assert.deepEqual(run('fromjson', '  [1,\n2]  '), [[1, 2]]);
  assert.deepEqual(run('fromjson', '\uFEFF[1,2]'), [[1, 2]]);
});

test('reads numbers as doubles', () => {
  assert.deepEqual(run('fromjson', 'nan'), [NaN]);
  assert.deepEqual(run('fromjson', 'NaN'), [NaN]);
  assert.deepEqual(run('fromjson', '-nan'), [NaN]);
  assert.deepEqual(run('fromjson', 'inf'), [Number.MAX_VALUE]);
  assert.deepEqual(run('fromjson', '-Infinity'), [-Number.MAX_VALUE]);
  assert.deepEqual(run('fromjson', '1e309'), [Infinity]);
  assert.deepEqual(run('fromjson', '-1e309'), [-Infinity]);
  assert.deepEqual(run('fromjson', '1e-999'), [0]);
  assert.deepEqual(run('fromjson', '4e-324'), [5e-324]);
  assert.deepEqual(run('fromjson', '0e999'), [0]);
});

test('rejects non-strings', () => {
  fails('fromjson', 5, 'number (5) only strings can be parsed');
  fails('fromjson', null, 'null (null) only strings can be parsed');
  fails('fromjson', true, 'boolean (true) only strings can be parsed');
  fails('fromjson', [1, 2], 'array ([1,2]) only strings can be parsed');
  fails('fromjson', { a: 1 }, 'object ({"a":1}) only strings can be parsed');
});

test('rejects invalid words', () => {
  fails('fromjson', 'x', "Invalid numeric literal at EOF at line 1, column 1 (while parsing 'x')");
  fails('fromjson', '[1x]', "Invalid numeric literal at line 1, column 4 (while parsing '[1x]')");
  fails('fromjson', '[1;2]', "Invalid numeric literal at line 1, column 5 (while parsing '[1;2]')");
  fails('fromjson', 'truex', "Invalid literal at EOF at line 1, column 5 (while parsing 'truex')");
  fails('fromjson', 'nul', "Invalid literal at EOF at line 1, column 3 (while parsing 'nul')");
  fails('fromjson', 'n', "Invalid numeric literal at EOF at line 1, column 1 (while parsing 'n')");
  fails('fromjson', 'nan(123)', "Invalid numeric literal at EOF at line 1, column 8 (while parsing 'nan(123)')");
  fails('fromjson', '{a: 1}', "Invalid numeric literal at line 1, column 3 (while parsing '{a: 1}')");
});

test('rejects bad strings', () => {
  fails('fromjson', '"\\q"', "Invalid escape at line 1, column 4 (while parsing '\"\\q\"')");
  fails('fromjson', '"\\u12x"', "Invalid \\uXXXX escape at line 1, column 7 (while parsing '\"\\u12x\"')");
  fails('fromjson', '"\\u12x4"', "Invalid characters in \\uXXXX escape at line 1, column 8 (while parsing '\"\\u12x4\"')");
  fails('fromjson', '"\\uD83D"', "Invalid \\uXXXX\\uXXXX surrogate pair escape at line 1, column 8 (while parsing '\"\\uD83D\"')");
  fails('fromjson', '"\\uD83D\\uDE0G"', "Invalid \\uXXXX\\uXXXX surrogate pair escape at line 1, column 14 (while parsing '\"\\uD83D\\uDE0G\"')");
  fails('fromjson', '"a', "Unfinished string at EOF at line 1, column 2 (while parsing '\"a')");
  fails('fromjson', '"a\tb"', "Invalid string: control characters from U+0000 through U+001F must be escaped at line 1, column 5 (while parsing '\"a\tb\"')");
  fails('fromjson', "'a'", "Invalid string literal; expected \", but got ' at EOF at line 1, column 3 (while parsing ''a'')");
  fails('fromjson', "{'a': 123}", "Invalid string literal; expected \", but got ' at line 1, column 5 (while parsing '{'a': 123}')");
});

test('rejects bad structure', () => {
  fails('fromjson', '', "Expected JSON value (while parsing '')");
  fails('fromjson', '   ', "Expected JSON value (while parsing '   ')");
  fails('fromjson', '[1, 2,}', "Unmatched '}' at line 1, column 7 (while parsing '[1, 2,}')");
  fails('fromjson', '[1,]', "Expected another array element at line 1, column 4 (while parsing '[1,]')");
  fails('fromjson', '{"a":1,}', "Expected another key-value pair at line 1, column 8 (while parsing '{\"a\":1,}')");
  fails('fromjson', '{1: 2}', "Object keys must be strings at line 1, column 3 (while parsing '{1: 2}')");
  fails('fromjson', '{"a"}', "Objects must consist of key:value pairs at line 1, column 5 (while parsing '{\"a\"}')");
  fails('fromjson', '[1 2, 3]', "Expected separator between values at line 1, column 5 (while parsing '[1 2, 3]')");
  fails('fromjson', '[1,', "Unfinished JSON term at EOF at line 1, column 3 (while parsing '[1,')");
  fails('fromjson', '{"a":1} 2', "Unexpected extra JSON values (while parsing '{\"a\":1} 2')");
  fails('fromjson', '1,', "Expected value before ',' at line 1, column 2 (while parsing '1,')");
  fails('fromjson', '1:2', "Expected string key before ':' at line 1, column 2 (while parsing '1:2')");
  fails('fromjson', '[1, 2: 3]', "':' not as part of an object at line 1, column 6 (while parsing '[1, 2: 3]')");
  fails('fromjson', '}', "Unmatched '}' at line 1, column 1 (while parsing '}')");
  fails('fromjson', '[1}', "Objects must consist of key:value pairs at line 1, column 3 (while parsing '[1}')");
});

test('catches errors as values', () => {
  assert.deepEqual(run('try fromjson catch .', '"a"'), ['a']);
  assert.deepEqual(run('try fromjson catch .', 'x'), ['Invalid numeric literal at EOF at line 1, column 1 (while parsing \'x\')']);
  assert.deepEqual(run('try fromjson catch .', '[1x]'), ['Invalid numeric literal at line 1, column 4 (while parsing \'[1x]\')']);
});
