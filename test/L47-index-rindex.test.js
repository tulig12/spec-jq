// L47-index-rindex: index(i) and rindex(i), the first and the last position, or null.

import { test } from 'node:test';
import assert from 'node:assert';
import { jq } from '../src/index.js';

const run = (filter, input) => [...jq(filter, input)];
const fails = (filter, input, value) => assert.throws(() => run(filter, input), (e) => e.name === 'JqError' && e.value === value);

test('first and last positions in a string (L47-index-rindex.ex1, ex2, ex3 pieces)', () => {
  const text = 'a,b|c,d,e||f,g,h,|,|,i,j';
  assert.deepEqual(run('index(",", "|")', text), [1, 3]);
  assert.deepEqual(run('rindex(",", "|")', text), [22, 19]);
  assert.deepEqual(run('indices(",", "|")', text), [[1, 5, 7, 12, 14, 16, 18, 20, 22], [3, 9, 10, 17, 19]]);
  assert.deepEqual(run('index(",")', 'a,bc,def,ghij,klmno'), [1]);
  assert.deepEqual(run('rindex(",")', 'a,bc,def,ghij,klmno'), [13]);
  assert.deepEqual(run('index("aba")', 'xababababax'), [1]);
  assert.deepEqual(run('rindex("aba")', 'xababababax'), [7]);
  assert.deepEqual(run('index("!")', 'здравствуй мир!'), [14]);
  assert.deepEqual(run('.[:rindex("x")]', '正xyz'), ['正']);
  assert.deepEqual(run('index("")', ''), [null]);
  assert.deepEqual(run('index("ana")', 'banana'), [1]);
  assert.deepEqual(run('rindex("ana")', 'banana'), [3]);
});

test('first and last positions in an array', () => {
  assert.deepEqual(run('index(1)', [1, 2, 1]), [0]);
  assert.deepEqual(run('rindex(1)', [1, 2, 1]), [2]);
  assert.deepEqual(run('index(9)', [1, 2]), [null]);
  assert.deepEqual(run('index(.[0])', [[1], 1, 2, 1]), [1]);
  assert.deepEqual(run('rindex(.[0])', [[1], 1, 2, 1]), [3]);
  assert.deepEqual(run('index(.[0])', [[1, 2], 0, 1, 2, 3, 1, 4, 2, 5, 1, 2, 6, 7]), [2]);
  assert.deepEqual(run('rindex(.[0])', [[1, 2], 0, 1, 2, 3, 1, 4, 2, 5, 1, 2, 6, 7]), [9]);
  assert.deepEqual(run('index(.[0])', [[], 1, 2]), [null]);
});

test('any other input answers as jq index does', () => {
  // On an object input indices answers the VALUE at the key, and index/rindex take the first/last element OF
  // THAT VALUE (or jq's exact error) — never the value itself (jq 1.8.2, verified): {"a":1} | index("a") errors,
  // {"a":[3,true,0]} | rindex("a") is 0.
  assert.deepEqual(run('index("a")', { a: [3, true, 0] }), [3]);
  assert.deepEqual(run('rindex("a")', { a: [3, true, 0] }), [0]);
  assert.deepEqual(run('index("a")', { a: [1, 2] }), [1]);
  assert.deepEqual(run('rindex("a")', { a: [1, 2] }), [2]);
  assert.deepEqual(run('index("b")', { a: 1 }), [null]);
  assert.deepEqual(run('index("a")', { a: null }), [null]);
  assert.deepEqual(run('rindex("a")', { a: null }), [null]);
  assert.deepEqual(run('index(1)', null), [null]);
  assert.deepEqual(run('rindex(1)', null), [null]);
  // index([]) on null raises 'Cannot index null with array ([])'; the filter needs L08-collections, so the
  // differential harness covers that case against jq instead of this file.
  assert.deepEqual(run('index(.[0])', [[], 1, 2]), [null]);
  fails('index("a")', { a: 1 }, 'Cannot index number with number (0)');
  fails('rindex("a")', { a: 1 }, 'Cannot index number with object ({"start":-1,"end":null})');
  fails('index("a")', { a: 'xy' }, 'Cannot index string with number (0)');
  fails('rindex("a")', { a: 'xy' }, 'Cannot index string with number (0)');
  fails('index("a")', { a: true }, 'Cannot index boolean with number (0)');
  fails('rindex("a")', { a: true }, 'Cannot index boolean with object ({"start":-1,"end":null})');
  fails('index("a")', { a: { b: 1 } }, 'Cannot index object with number (0)');
  fails('rindex("a")', { a: { b: 1 } }, 'Cannot index object with object ({"start":-1,"end":null})');
  fails('index(1)', { a: 1 }, 'Cannot index object with number (1)');
  fails('rindex(1)', 'abc', 'Cannot index string with number (1)');
});
