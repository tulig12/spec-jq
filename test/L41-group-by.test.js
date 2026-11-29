// L41-group-by: group_by(f) sorts by the key, every output of f, then groups equal keys.

import { test } from 'node:test';
import assert from 'node:assert';
import { jq } from '../src/index.js';

const run = (filter, input) => [...jq(filter, input)];
const fails = (filter, input, value) => assert.throws(() => run(filter, input), (e) => e.name === 'JqError' && e.value === value);

test('groups by the key, in sorted key order (L41-group-by.ex1)', () => {
  const rows = [{ a: 1, b: 4, c: 14 }, { a: 4, b: 1, c: 3 }, { a: 1, b: 4, c: 3 }, { a: 0, b: 2, c: 43 }];
  assert.deepEqual(run('(sort_by(.b) | sort_by(.a)), sort_by(.a, .b), sort_by(.b, .c), group_by(.b), group_by(.a + .b - .c == 2)', rows), [
    [{ a: 0, b: 2, c: 43 }, { a: 1, b: 4, c: 14 }, { a: 1, b: 4, c: 3 }, { a: 4, b: 1, c: 3 }],
    [{ a: 0, b: 2, c: 43 }, { a: 1, b: 4, c: 14 }, { a: 1, b: 4, c: 3 }, { a: 4, b: 1, c: 3 }],
    [{ a: 4, b: 1, c: 3 }, { a: 0, b: 2, c: 43 }, { a: 1, b: 4, c: 3 }, { a: 1, b: 4, c: 14 }],
    [[{ a: 4, b: 1, c: 3 }], [{ a: 0, b: 2, c: 43 }], [{ a: 1, b: 4, c: 14 }, { a: 1, b: 4, c: 3 }]],
    [[{ a: 1, b: 4, c: 14 }, { a: 0, b: 2, c: 43 }], [{ a: 4, b: 1, c: 3 }, { a: 1, b: 4, c: 3 }]],
  ]);
  assert.deepEqual(run('group_by(.)', [3, 1, 2, 1, 3, 2]), [[[1, 1], [2, 2], [3, 3]]]);
  assert.deepEqual(run('group_by(.)', []), [[]]);
  assert.deepEqual(run('group_by(empty)', [3, 1, 2]), [[[3, 1, 2]]]);
  assert.deepEqual(run('group_by(.a)', [{ a: 1, i: 0 }, { a: 2, i: 1 }, { a: 1, i: 2 }]),
    [[[{ a: 1, i: 0 }, { a: 1, i: 2 }], [{ a: 2, i: 1 }]]]);
});

test('NaN never equals itself, so each NaN is its own group', () => {
  assert.deepEqual(run('group_by(.)', [Number.NaN, 1, Number.NaN]), [[[Number.NaN], [Number.NaN], [1]]]);
});

test('errors: a value that cannot be grouped, iterated, or keyed', () => {
  fails('group_by(.)', { x: { a: 1 } },
    'object ({"x":{"a":1}}) and array ([[{"a":1}]]) cannot be sorted, as they are not both arrays');
  fails('group_by(.)', 5, 'Cannot iterate over number (5)');
  fails('group_by(.)', 'x', 'Cannot iterate over string ("x")');
  fails('group_by(.a.b)', [{ a: 1 }], 'Cannot index number with string ("b")');
});
