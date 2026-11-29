// L53-ascii-case: ascii_downcase and ascii_upcase move ASCII letters only.

import { test } from 'node:test';
import assert from 'node:assert';
import { jq } from '../src/index.js';

const run = (filter, input) => [...jq(filter, input)];
const fails = (filter, input, value) => assert.throws(() => run(filter, input), (e) => e.name === 'JqError' && e.value === value);

test('only the ASCII letters move (L53-ascii-case.ex1)', () => {
  assert.deepEqual(run('ascii_upcase', 'useful but not for é'), ['USEFUL BUT NOT FOR é']);
  assert.deepEqual(run('ascii_downcase', 'USEFUL BUT NOT FOR é'), ['useful but not for é']);
  assert.deepEqual(run('ascii_upcase', 'AbC dEf 123 ÀÉß😀'), ['ABC DEF 123 ÀÉß😀']);
  assert.deepEqual(run('ascii_downcase', 'AbC dEf 123 ÀÉß😀'), ['abc def 123 ÀÉß😀']);
  assert.deepEqual(run('ascii_upcase', ''), ['']);
  assert.deepEqual(run('ascii_downcase', 'aBc|{z}~'), ['abc|{z}~']);
  assert.deepEqual(run('ascii_upcase', 'aBc|{z}~'), ['ABC|{Z}~']);
});

test('errors: a non-string carries the explode message', () => {
  fails('ascii_downcase', 5, 'explode input must be a string');
  fails('ascii_upcase', null, 'explode input must be a string');
  fails('ascii_downcase', [], 'explode input must be a string');
});
