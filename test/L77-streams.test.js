// L77-streams: tostream, fromstream(f) and truncate_stream(f). Every expected value is what jq-1.8.2
// answers. tostream is a post-order walk: a leaf or an empty container is the pair [path, value], and a
// non-empty container is its children first, then one close marker [lastChildPath]. fromstream rebuilds
// a value from such a stream, emitting only when a close marker arrives; a stream with no close marker
// emits nothing. truncate_stream strips the first n path elements off each pair, and its filter runs on
// null, not on the input.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { jq } from '../src/index.js';

const run = (filter, input) => JSON.parse(JSON.stringify([...jq(filter, input)]));
const gives = (filter, input, ...outputs) => assert.deepEqual(run(filter, input), outputs);
const fails = (filter, input, value) => assert.throws(() => run(filter, input), (e) => e.name === 'JqError' && e.value === value);

test('tostream walks a value in post-order, children before their parent', () => {
  gives('tostream', 5, [[], 5]);
  gives('tostream', null, [[], null]);
  gives('tostream', 'abc', [[], 'abc']);
  gives('tostream', [], [[], []]);
  gives('tostream', {}, [[], {}]);
  gives('tostream', [1, 2], [[0], 1], [[1], 2], [[1]]);
  gives('tostream', [1], [[0], 1], [[0]]);
  gives('tostream', { a: 1 }, [['a'], 1], [['a']]);
  gives('tostream', { a: 1, b: 2 }, [['a'], 1], [['b'], 2], [['b']]);
  gives('tostream', { a: [1, { b: 2 }], c: null },
    [['a', 0], 1], [['a', 1, 'b'], 2], [['a', 1, 'b']], [['a', 1]], [['c'], null], [['c']]);
  gives('tostream', [[1], [2, 3]],
    [[0, 0], 1], [[0, 0]], [[1, 0], 2], [[1, 1], 3], [[1, 1]], [[1]]);
  gives('tostream', [[]], [[0], []], [[0]]);
  gives('tostream', { a: [] }, [['a'], []], [['a']]);
  gives('tostream', { a: { b: { c: 1 } } },
    [['a', 'b', 'c'], 1], [['a', 'b', 'c']], [['a', 'b']], [['a']]);
  gives('tostream', [1, 'x', null, true, [2], { k: 3 }],
    [[0], 1], [[1], 'x'], [[2], null], [[3], true], [[4, 0], 2], [[4, 0]], [[5, 'k'], 3], [[5, 'k']], [[5]]);
});

test('fromstream rebuilds a value, and only a close marker makes it emit', () => {
  gives('fromstream([[0], 1], [[1], 2], [[1]])', null, [1, 2]);
  gives('fromstream([[0], 1], [[1], 2])', null);
  gives('fromstream([[0], 1], [[0]])', null, [1]);
  gives('fromstream([[], 5], [[], 6])', null, 5, 6);
  gives('fromstream([[0], 1], [[0]], [[1], 2], [[1]])', null, [1], [null, 2]);
  gives('fromstream(empty)', null);
  gives('fromstream([[], 5])', null, 5);
  gives('fromstream([["a"], 1], [["a"]])', null, { a: 1 });
  gives('fromstream([["a", 0], 1], [["a", 0]])', null);
  gives('fromstream([["a", 0], 1], [["a"]])', null, { a: [1] });
  gives('fromstream([["a"], 1], [["b"], 2], [["a"]])', null, { a: 1, b: 2 });
  gives('fromstream([[0], 1], [[0], 9], [[0]])', null, [9]);
  gives('fromstream([[0], 1], [[1]])', null, [1]);
  gives('fromstream([[0], 1], [[2]])', null, [1]);
  gives('fromstream([[0, 1], 5], [[0, 1]])', null);
  gives('fromstream([])', null);
  gives('fromstream([[], 1], [])', null, 1);
  gives('fromstream([[0], 1], [[0], 2], [[0]], [[1], 3], [[1]])', null, [2], [null, 3]);
  gives('fromstream([[0, 0], 1], [[0, 1], 2], [[0, 1]], [[0]])', null, [[1, 2]]);
  fails('fromstream([[0], 1], [[0, 1], 2], [[0, 1]])', null, 'Cannot index number with number (1)');
  gives('fromstream([[5], 1], [[5]])', null, [null, null, null, null, null, 1]);
  fails('fromstream([[-1], 1], [[-1]])', null, 'Out of bounds negative array index');
});

test('fromstream runs its filter on the input, and a bad pair raises', () => {
  gives('fromstream(.)', [[0], 1]);
  gives('fromstream(.[])', [[[0], 1], [[0]]], [1]);
  fails('fromstream(.[] | .)', [[0], 1], 'Cannot index number with number (0)');
  gives('fromstream(if . then [[0], 1], [[0]] else empty end)', true, [1]);
  gives('fromstream(if . then [[0], 1], [[0]] else empty end)', false);
  fails('fromstream(5)', null, 'Cannot index number with number (0)');
  fails('fromstream("ab")', null, 'Cannot index string with number (0)');
  fails('fromstream([0, 1])', null, 'array (["x"]) and number (0) cannot be added');
  fails('fromstream([[0], 1], 5)', null, 'Cannot index number with number (0)');
  fails('fromstream([[-3], 1], [[-3]])', null, 'Out of bounds negative array index');
  gives('fromstream([[0, "a"], 1], [[0, "a"]])', null);
});

test('tostream and fromstream round-trip, both ways', () => {
  gives('fromstream(tostream)', [1, 2], [1, 2]);
  gives('fromstream(tostream)', { a: [1, { b: 2 }], c: null }, { a: [1, { b: 2 }], c: null });
  gives('fromstream(tostream)', 5, 5);
  gives('fromstream(tostream)', [], []);
  gives('fromstream(tostream)', {}, {});
  gives('fromstream(tostream)', 'abc', 'abc');
  gives('fromstream(tostream)', [null, true, 'x'], [null, true, 'x']);
  gives('[tostream] | fromstream(.[])', [1, 2], [1, 2]);
  gives('[tostream] | fromstream(.[])', { a: 1, b: [2] }, { a: 1, b: [2] });
});

test('truncate_stream strips the first n path elements, and its filter runs on null', () => {
  gives('1 | truncate_stream([[0, 0], 5], [[1], 6])', null, [[0], 5]);
  gives('1 | truncate_stream([[0, 0], 5], [[0, 0]])', null, [[0], 5], [[0]]);
  gives('0 | truncate_stream([[0], 5])', null, [[0], 5]);
  gives('2 | truncate_stream([[0, 0], 5])', null);
  gives('1.5 | truncate_stream([[0, 0], 5], [[0, 0, 0], 6])', null, [[0], 5], [[0, 0], 6]);
  gives('-1 | truncate_stream([[0, 0], 5])', null, [[0], 5]);
  gives('"a" | truncate_stream([[0, 0], 5])', null);
  gives('null | truncate_stream([[0, 0], 5])', null, [[0, 0], 5]);
  fails('true | truncate_stream([[0, 0], 5])', null, 'Array/string slice indices must be integers');
  fails('false | truncate_stream([[0, 0], 5])', null, 'Array/string slice indices must be integers');
  gives('1 | truncate_stream(empty)', null);
  gives('1 | truncate_stream([[], 5])', null);
  gives('1 | truncate_stream([[0], 5], [[0]])', null);
  gives('0 | truncate_stream([[0], 5], [[0]])', null, [[0], 5], [[0]]);
  gives('3 | truncate_stream([[0, 1, 2, 3], 5])', null, [[3], 5]);
  gives('1 | truncate_stream([["a", "b"], 5])', null, [['b'], 5]);
  gives('1 | truncate_stream([[0, 0], 5], [[0], 6])', null, [[0], 5]);
  gives('1 | truncate_stream(paths)', { a: 1 });
  gives('1 | truncate_stream(["a"])', { a: 1 });
  gives('1 | truncate_stream(tostream)', { a: [1, 2] });
  gives('0 | truncate_stream([1, 2] | tostream)', null, [[0], 1], [[1], 2], [[1]]);
  gives('1 | truncate_stream([1, 2] | tostream)', null);
  gives('0 | truncate_stream({a: [1, 2]} | tostream)', null, [['a', 0], 1], [['a', 1], 2], [['a', 1]], [['a']]);
  gives('1 | truncate_stream({a: [1, 2]} | tostream)', null, [[0], 1], [[1], 2], [[1]]);
  gives('2 | truncate_stream({a: [1, {b: 2}]} | tostream)', null, [['b'], 2], [['b']]);
  fails('1 | truncate_stream(5)', null, 'Cannot index number with number (0)');
  fails('1 | truncate_stream("ab")', null, 'Cannot index string with number (0)');
  gives('1 | truncate_stream([0])', null);
});
