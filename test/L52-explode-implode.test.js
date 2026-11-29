// L52-explode-implode: explode and implode, code points, surrogates and invalid input.

import { test } from 'node:test';
import assert from 'node:assert';
import { jq } from '../src/index.js';

const run = (filter, input) => [...jq(filter, input)];
const fails = (filter, input, value) => assert.throws(() => run(filter, input), (e) => e.name === 'JqError' && e.value === value);

test('explode gives code points', () => {
  assert.deepEqual(run('explode', 'abc'), [[97, 98, 99]]);
  assert.deepEqual(run('explode', ''), [[]]);
  assert.deepEqual(run('explode', 'a\u0000b'), [[97, 0, 98]]);
  assert.deepEqual(run('explode', 'é'), [[233]]);
  assert.deepEqual(run('explode', '😀'), [[128512]]);
  assert.deepEqual(run('explode', '🇬🇧'), [[127468, 127463]]);
});

test('implode builds from code points, U+FFFD outside the range (L52-explode-implode.ex1)', () => {
  assert.deepEqual(
    run('implode|explode', [-1, 0, 1, 2, 3, 1114111, 1114112, 55295, 55296, 57343, 57344, 1.1, 1.9]),
    [[65533, 0, 1, 2, 3, 1114111, 65533, 55295, 65533, 65533, 57344, 1, 1]]);
  assert.deepEqual(run('implode', [72, 105]), ['Hi']);
  assert.deepEqual(run('implode', []), ['']);
  assert.deepEqual(run('implode', [97.9, 98.1]), ['ab']);
  assert.deepEqual(run('implode', [128512]), ['😀']);
  assert.deepEqual(run('implode', [0, 1114111]), ['\u0000\u{10ffff}']);
});

test('an index that cannot run is the error try sees (L52-explode-implode.ex2)', () => {
  assert.deepEqual(run('try 0[implode] catch .', []), ['Cannot index number with string ("")']);
});

test('errors: wrong input kinds and non-numeric elements', () => {
  fails('explode', 5, 'explode input must be a string');
  fails('explode', null, 'explode input must be a string');
  fails('explode', [], 'explode input must be a string');
  fails('implode', 5, 'implode input must be an array');
  fails('implode', 'ab', 'implode input must be an array');
  fails('implode', [97, 'b'], 'string ("b") can\'t be imploded, unicode codepoint needs to be numeric');
  fails('implode', [Number.NaN], 'number (null) can\'t be imploded, unicode codepoint needs to be numeric');
  fails('implode', [{}], 'object ({}) can\'t be imploded, unicode codepoint needs to be numeric');
  fails('implode', [null], 'null (null) can\'t be imploded, unicode codepoint needs to be numeric');
});
