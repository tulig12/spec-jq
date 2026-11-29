// L71-capture-scan: capture, capture(re; flags), scan, scan(re; flags). Every expected value is what
// jq-1.8.2 answers (probed on the real binary). capture yields one object per match, with only the named
// captures; scan yields the array of all capture strings per match when the pattern has groups, else the
// whole match string.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { jq } from '../src/index.js';

const run = (filter, input) => JSON.parse(JSON.stringify([...jq(filter, input)]));
const gives = (filter, input, ...outputs) => assert.deepEqual(run(filter, input), outputs);
const fails = (filter, input, value) =>
  assert.throws(() => run(filter, input), (e) => e.name === 'JqError' && e.value === value);

test('capture: only named captures, unmatched null, repeated name last wins', () => {
  gives('capture("(?<y>\\\\d+)-(?<m>\\\\d+)-(?<d>\\\\d+)")', '2026-11-29', { y: '2026', m: '11', d: '29' });
  gives('capture("b")', 'abc', {});
  gives('capture("(b)")', 'abc', {});
  gives('capture("(?<x>a)(?<y>z)?")', 'ab', { x: 'a', y: null });
  gives('capture("(?<x>a)(?<x>b)")', 'ab', { x: 'b' });
  gives('capture("(?<x>b)")', 'abc', { x: 'b' });
  gives('capture("z")', 'abc');
  gives('capture("a"; "g")', 'banana', {}, {}, {});
  gives('capture("(?<x>a)"; "g")', 'banana', { x: 'a' }, { x: 'a' }, { x: 'a' });
});

test('capture/1 unpacks a [regex, flags] array; anything else errors', () => {
  gives('capture(["a","i"])', 'a', {});
  gives('capture(["a","i","x"])', 'a', {});
  gives('capture("a")', 'a', {});
  fails('capture(123)', 'a', 'number not a string or array');
  fails('capture([])', 'a', 'array not a string or array');
  fails('capture(123; "i")', 'a', 'number (123) is not a string');
  fails('capture("a")', 123, 'number (123) cannot be matched, as it is not a string');
  fails('capture("a")', null, 'null (null) cannot be matched, as it is not a string');
});

test('scan: whole match strings, or the array of capture strings', () => {
  gives('scan("a")', 'aaa', 'a', 'a', 'a');
  gives('scan("(\\\\d+)-(\\\\d+)-(\\\\d+)")', '2026-11-29', ['2026', '11', '29']);
  gives('scan("(a)(z)?")', 'ab', ['a', null]);
  gives('scan("(\\\\d)")', 'a1b2', ['1'], ['2']);
  gives('scan("\\\\d")', 'a1b2', '1', '2');
  gives('scan("[,;]")', 'a,b;c', ',', ';');
  gives('scan("a*")', 'aaa', 'aaa', '');
  gives('scan("(?=u)")', 'qux', '');
  gives('scan("z")', 'abc');
});

test('scan/2: flags, the "g" prefix, and the regex-outermost argument order', () => {
  gives('scan("a"; "i")', 'Ab', 'A');
  gives('scan("a"; "g")', 'banana', 'a', 'a', 'a');
  gives('[scan(("b","a"); ("i",""))]', 'banana', ['b', 'b', 'a', 'a', 'a', 'a', 'a', 'a']);
  gives('[scan(("(\\\\d)"); ("i",""))]', 'a1b2', [['1'], ['2'], ['1'], ['2']]);
  fails('scan(["a","i"])', 'a', 'array (["a","i"]) is not a string');
  fails('scan(123)', 'a', 'number (123) is not a string');
  fails('scan("a"; 5)', 'a', 'string ("g") and number (5) cannot be added');
});

test('capture/2 runs the flags outermost and the regex innermost', () => {
  gives('[capture(("(?<x>b)","(?<x>a)"); ("i",""))]', 'banana',
    [{ x: 'b' }, { x: 'a' }, { x: 'b' }, { x: 'a' }]);
  gives('[capture(("a","b"))]', 'banana', [{}, {}]);
  gives('[scan(("a","b"))]', 'banana', ['a', 'a', 'a', 'b']);
});
