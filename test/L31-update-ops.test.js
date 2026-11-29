// L31-update-ops: `+=`, `-=`, `*=`, `/=`, `%=` and `//=`. Every expected value is what jq-1.8.2 answers
// (probed on the real binary). The RHS is evaluated ONCE on the original input, before any path is touched,
// and stored; the update is then `. <op> $rhs` (`. // $rhs` for `//=`) inside L29's _modify. So the RHS never
// sees the value at the path, it is evaluated even when the left side is truthy, and each of its outputs
// forks a whole update run.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { compile } from '../src/compile.js';
import { jq } from '../src/index.js';

const run = (filter, input) => JSON.parse(JSON.stringify([...jq(filter, input)]));
const gives = (filter, input, ...outputs) => assert.deepEqual(run(filter, input), outputs);
const fails = (filter, input, value) =>
  assert.throws(() => run(filter, input), (e) => e.name === 'JqError' && e.value === value);

test('the six ops on numbers, strings, arrays and objects', () => {
  gives('.[] += 2, .[] *= 2, .[] -= 2, .[] /= 2, .[] %=2', [1, 3, 5],
    [3, 5, 7], [2, 6, 10], [-1, 1, 3], [0.5, 1.5, 2.5], [1, 1, 1]);
  gives('.foo += .foo', { foo: 2 }, { foo: 4 });
  gives('.a += {"y":2}', { a: { x: 1 } }, { a: { x: 1, y: 2 } });
  gives('.a += [2]', { a: [1] }, { a: [1, 2] });
  gives('.a *= 2', { a: 'ab' }, { a: 'abab' });
  gives('.a -= 1', { a: 5 }, { a: 4 });
  gives('.a %= 3', { a: 10 }, { a: 1 });
  gives('.a /= 2', { a: 7 }, { a: 3.5 });
  gives('.b += 1', { a: 1 }, { a: 1, b: 1 });
  gives('.a.b += 1', {}, { a: { b: 1 } });
  gives('.a[0] += 1', { a: [5] }, { a: [6] });
  gives('.a += 1 + 2', { a: 1 }, { a: 4 });
  gives('.a += 1 | .a', { a: 1 }, 2);
});

test('the RHS is evaluated once, on the original input', () => {
  gives('(.a,.b) += .a', { a: 1, b: 2 }, { a: 2, b: 3 });
  gives('(.a,.b) += 1', { a: 1, b: 2 }, { a: 2, b: 3 });
  gives('.[] //= .[0]', ['hello', true, false, [false], null],
    ['hello', true, 'hello', [false], 'hello']);
});

test('each RHS output forks a whole update; an empty RHS yields nothing', () => {
  gives('.a += (2,3)', { a: 1 }, { a: 3 }, { a: 4 });
  gives('.a //= (2,3)', { a: null }, { a: 2 }, { a: 3 });
  gives('.a //= (2,3)', { a: 1 }, { a: 1 }, { a: 1 });
  gives('.a += empty', { a: 1 });
});

test('`//=` keeps a truthy value, takes the RHS for false and null', () => {
  gives('.a //= 5', { a: false }, { a: 5 });
  gives('.a //= 5', { a: 0 }, { a: 0 });
  gives('.a //= 5', {}, { a: 5 });
  gives('.a //= 5', { a: null }, { a: 5 });
  gives('.a //= .b', { a: null }, { a: null });
});

test('errors: a bad operand, a failing RHS, a first path that fails', () => {
  fails('.a += 1', { a: 'x' }, 'string ("x") and number (1) cannot be added');
  fails('.a /= 0', { a: 7 }, 'number (7) and number (0) cannot be divided because the divisor is zero');
  fails('.a += error("x")', { a: 1 }, 'x');
  fails('.a //= error("x")', { a: 1 }, 'x');
  fails('(.a,.b) += 1', { a: 'x', b: 2 }, 'string ("x") and number (1) cannot be added');
  fails('.a + 1 += 2', { a: 1 }, 'Invalid path expression with result 2');
});

test('parsing: an UpdateOp node at power 40, right-associative RHS', () => {
  const node = compile('.a += 1');
  assert.equal(node.kind, 'UpdateOp');
  assert.equal(node.op, '+=');
  assert.equal(compile('.a //= 1').op, '//=');
});
