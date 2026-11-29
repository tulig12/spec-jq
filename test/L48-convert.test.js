import assert from 'node:assert/strict';
import test from 'node:test';
import { jq, JqError } from '../src/index.js';

function outputs(filter, input = null) {
  return JSON.parse(JSON.stringify([...jq(filter, input)]));
}

function runtime(message) {
  return (error) => error instanceof JqError && error.value === message;
}

function counts(text) {
  return {
    len: text.length,
    openSquare: (text.match(/\[/g) || []).length,
    closeSquare: (text.match(/\]/g) || []).length,
    openCurly: (text.match(/\{/g) || []).length,
    closeCurly: (text.match(/\}/g) || []).length,
    markerAt: text.indexOf('<skipped: too deep>'),
  };
}

test('tostring keeps a string and writes every other value as its JSON text', () => {
  assert.deepEqual(outputs('tostring', 'hello'), ['hello']);
  assert.deepEqual(outputs('tostring', ''), ['']);
  assert.deepEqual(outputs('tostring', 1.5), ['1.5']);
  assert.deepEqual(outputs('tostring', -0), ['-0']);
  assert.deepEqual(outputs('tostring', 0.00001), ['1e-05']);
  assert.deepEqual(outputs('tostring', true), ['true']);
  assert.deepEqual(outputs('tostring', false), ['false']);
  assert.deepEqual(outputs('tostring', null), ['null']);
  assert.deepEqual(outputs('tostring', [1, 'a', null]), ['[1,"a",null]']);
  assert.deepEqual(outputs('tostring', { a: [1, 'x', null] }), ['{"a":[1,"x",null]}']);
  assert.deepEqual(outputs('tostring', {}), ['{}']);
  assert.deepEqual(outputs('tostring', []), ['[]']);
  assert.deepEqual(outputs('"x" | tostring'), ['x']);
  assert.deepEqual(outputs('keys[] | tostring?', { a: '1', b: '2', c: '3' }), ['a', 'b', 'c']);
});

test('tostring writes non-finite numbers as core dump does', () => {
  assert.equal([...jq('tostring', Number.NaN)][0], 'null');
  assert.equal([...jq('tostring', Infinity)][0], '1.7976931348623157e+308');
  assert.equal([...jq('tostring', -Infinity)][0], '-1.7976931348623157e+308');
});

test('tojson writes compact JSON text with jq escaping', () => {
  assert.deepEqual(outputs('tojson', 'hello'), ['"hello"']);
  assert.deepEqual(outputs('tojson', ''), ['""']);
  assert.deepEqual(outputs('tojson', 5), ['5']);
  assert.deepEqual(outputs('tojson', -0), ['-0']);
  assert.deepEqual(outputs('tojson', true), ['true']);
  assert.deepEqual(outputs('tojson', null), ['null']);
  assert.deepEqual(outputs('tojson', [1, 'a', null]), ['[1,"a",null]']);
  assert.deepEqual(outputs('tojson', { b: 1, a: 2 }), ['{"b":1,"a":2}']);
  assert.deepEqual(outputs('tojson', [1e21, 1e-7, -0, 0.5]), ['[1e+21,1e-07,-0,0.5]']);
  assert.deepEqual(outputs('tojson', 'a\u0001b\u007fc\u001bd😀é'), ['"a\\u0001b\\u007fc\\u001bd😀é"']);
  assert.deepEqual(outputs('tojson', { é: '😀', 'a"b': 'c\\d' }), ['{"é":"😀","a\\"b":"c\\\\d"}']);
  assert.deepEqual(outputs('tojson', 'line\nbreak\ttab'), ['"line\\nbreak\\ttab"']);
});

test('tonumber parses the number grammar jq accepts', () => {
  for (const [text, expected] of [
    ['0', 0], ['+0', 0], ['123', 123], ['-123', -123], ['007', 7], ['00.5', 0.5],
    ['1.5', 1.5], ['-1.5', -1.5], ['0.5', 0.5], ['.5', 0.5], ['1.', 1], ['+1', 1], ['-876', -876],
    ['+5.43', 5.43], ['.89', 0.89], ['6.7', 6.7], ['1e3', 1000], ['1E3', 1000], ['1e+3', 1000],
    ['1e-3', 0.001], ['1.5e-3', 0.0015], ['5.e3', 5000], ['1.e3', 1000], ['1e03', 1000],
    ['5e-324', 5e-324], ['1e-323', 1e-323], ['0e999', 0], ['0e-999', 0],
  ]) {
    assert.deepEqual(outputs('tonumber', text), [expected], text);
  }
  for (const [text, expected] of [
    ['inf', Infinity], ['Inf', Infinity], ['INF', Infinity], ['iNf', Infinity], ['+inf', Infinity],
    ['-inf', -Infinity], ['Infinity', Infinity], ['InFiNiTy', Infinity], ['INFINITY', Infinity],
    ['+Infinity', Infinity], ['-Infinity', -Infinity],
  ]) {
    assert.equal([...jq('tonumber', text)][0], expected, text);
  }
  for (const text of ['nan', 'NaN', 'NAN', 'Nan', 'nAN', '+nan', '-nan', '+NAN', '-NAN']) {
    assert.equal(Number.isNaN([...jq('tonumber', text)][0]), true, text);
  }
  assert.equal([...jq('tonumber', '1e1000')][0], Infinity);
  assert.equal([...jq('tonumber', '-1e1000')][0], -Infinity);
  assert.equal([...jq('tonumber', '1e-1000')][0], 0);
  assert.equal([...jq('tonumber', 5)][0], 5);
  assert.equal(Object.is([...jq('tonumber', '-0')][0], -0), true);
  assert.equal(Object.is([...jq('tonumber', -0)][0], -0), true);
  assert.equal([...jq('tonumber', 1.5)][0], 1.5);
});

test('tonumber refuses anything outside the number grammar with jq message', () => {
  for (const text of [
    '', ' ', ' 1', '1 ', '\t1', '1\n', '1,000', '1_000', '1e', '1e+', '1e-', 'e3', '.', '-', '+',
    '--1', '1..2', '１２３', '1.5e', '0b1', '1.2.3', '1,5', '5.e', '.e3', '1E', '0x10', '0X1p4',
    'nan(123)', 'nan()', 'nanx', 'Infinityx', 'infi', 'in', 'tru', 'True', 'TRUE', '2a', ' 4', '5 ',
  ]) {
    const message = `string (${JSON.stringify(text)}) cannot be parsed as a number`;
    assert.throws(() => outputs('tonumber', text), runtime(message), text);
  }
  assert.deepEqual(outputs('try tonumber catch .', '123\u0000456'),
    ['string ("123\\u0000456") cannot be parsed as a number']);
  assert.throws(() => outputs('tonumber', null), runtime('null (null) cannot be parsed as a number'));
  assert.throws(() => outputs('tonumber', true), runtime('boolean (true) cannot be parsed as a number'));
  assert.throws(() => outputs('tonumber', false), runtime('boolean (false) cannot be parsed as a number'));
  assert.throws(() => outputs('tonumber', [1]), runtime('array ([1]) cannot be parsed as a number'));
  assert.throws(() => outputs('tonumber', { a: 1 }), runtime('object ({"a":1}) cannot be parsed as a number'));
});

test('tonumber error messages truncate a long value as jq does', () => {
  assert.deepEqual(outputs('try tonumber catch .', 'x'.repeat(40)),
    ['string ("xxxxxxxxxxxxxxxxxxxxxxxx...") cannot be parsed as a number']);
  assert.deepEqual(outputs('try tonumber catch .', Array.from({ length: 20 }, (_, i) => i)),
    ['array ([0,1,2,3,4,5,6,7,8,9,10,1...]) cannot be parsed as a number']);
});

test('toboolean parses the two words and passes a boolean through', () => {
  assert.deepEqual(outputs('toboolean', 'true'), [true]);
  assert.deepEqual(outputs('toboolean', 'false'), [false]);
  assert.deepEqual(outputs('toboolean', true), [true]);
  assert.deepEqual(outputs('toboolean', false), [false]);
  assert.deepEqual(outputs('map(toboolean)', ['false', 'true', false, true]), [[false, true, false, true]]);
});

test('toboolean refuses everything else with jq message', () => {
  for (const [input, message] of [
    [null, 'null (null) cannot be parsed as a boolean'],
    [0, 'number (0) cannot be parsed as a boolean'],
    [1, 'number (1) cannot be parsed as a boolean'],
    ['tru', 'string ("tru") cannot be parsed as a boolean'],
    ['truee', 'string ("truee") cannot be parsed as a boolean'],
    ['fals', 'string ("fals") cannot be parsed as a boolean'],
    ['falsee', 'string ("falsee") cannot be parsed as a boolean'],
    ['TRUE', 'string ("TRUE") cannot be parsed as a boolean'],
    ['False', 'string ("False") cannot be parsed as a boolean'],
    ['', 'string ("") cannot be parsed as a boolean'],
    [' true', 'string (" true") cannot be parsed as a boolean'],
    ['true ', 'string ("true ") cannot be parsed as a boolean'],
    [[], 'array ([]) cannot be parsed as a boolean'],
    [{}, 'object ({}) cannot be parsed as a boolean'],
  ]) {
    assert.throws(() => outputs('toboolean', input), runtime(message), JSON.stringify(input));
  }
  assert.deepEqual(outputs('.[] | try toboolean catch .', [null, 0, 'tru', 'truee', 'fals', 'falsee', [], {}]), [
    'null (null) cannot be parsed as a boolean',
    'number (0) cannot be parsed as a boolean',
    'string ("tru") cannot be parsed as a boolean',
    'string ("truee") cannot be parsed as a boolean',
    'string ("fals") cannot be parsed as a boolean',
    'string ("falsee") cannot be parsed as a boolean',
    'array ([]) cannot be parsed as a boolean',
    'object ({}) cannot be parsed as a boolean',
  ]);
  assert.deepEqual(outputs('"true\\u0000x", "false\\u0000" | try toboolean catch .'), [
    'string ("true\\u0000x") cannot be parsed as a boolean',
    'string ("false\\u0000") cannot be parsed as a boolean',
  ]);
  assert.deepEqual(outputs('try toboolean catch .', 'y'.repeat(50)),
    ['string ("yyyyyyyyyyyyyyyyyyyyyyyy...") cannot be parsed as a boolean']);
});

test('the L48 examples from the design run as jq runs them', () => {
  assert.deepEqual(outputs('1 + tonumber + ("10" | tonumber)', 4), [15]);
  assert.deepEqual(outputs('"123\\u0000456" | try tonumber catch .'),
    ['string ("123\\u0000456") cannot be parsed as a number']);
  assert.deepEqual(outputs('map(toboolean)', ['false', 'true', false, true]), [[false, true, false, true]]);
});

test('tojson and tostring stop at the depth jq stops at', () => {
  const flat = (n) => Array.from({ length: n }, () => 0);
  const arrayText = (n) => outputs('reduce .[] as $_ ([];[.]) | tojson', flat(n))[0];
  assert.deepEqual(counts(arrayText(10000)),
    { len: 20002, openSquare: 10001, closeSquare: 10001, openCurly: 0, closeCurly: 0, markerAt: -1 });
  assert.deepEqual(counts(arrayText(10001)),
    { len: 20021, openSquare: 10001, closeSquare: 10001, openCurly: 0, closeCurly: 0, markerAt: 10001 });
  const objectText = (n) => outputs('reduce .[] as $_ (0; {a: .}) | tojson', flat(n))[0];
  assert.deepEqual(counts(objectText(10000)),
    { len: 60001, openSquare: 0, closeSquare: 0, openCurly: 10000, closeCurly: 10000, markerAt: -1 });
  assert.deepEqual(counts(objectText(10001)),
    { len: 60025, openSquare: 0, closeSquare: 0, openCurly: 10001, closeCurly: 10001, markerAt: 50005 });
  const mixedText = outputs('reduce .[] as $_ ([]; [{a: .}]) | tojson', flat(10001))[0];
  assert.deepEqual(counts(mixedText),
    { len: 40021, openSquare: 5001, closeSquare: 5001, openCurly: 5000, closeCurly: 5000, markerAt: 30001 });
  const tostringText = outputs('reduce .[] as $_ ([];[.]) | tostring', flat(10001))[0];
  assert.deepEqual(counts(tostringText),
    { len: 20021, openSquare: 10001, closeSquare: 10001, openCurly: 0, closeCurly: 0, markerAt: 10001 });
});
