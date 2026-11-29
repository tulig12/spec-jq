// L57-formats: `@name`, `@name "...\(e)..."`, the builtin format(f), and the formats @text, @json, @html, @uri
// and @urid, with jq's messages for an unknown format and an input that is not a valid URI encoding.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { jq } from '../src/index.js';

const run = (filter, input) => [...jq(filter, input)];
const fails = (filter, input, value) => assert.throws(() => run(filter, input), (e) => e.name === 'JqError' && e.value === value);
const compileFails = (filter) => assert.throws(() => run(filter, null), (e) => e.name === 'JqCompileError');

test('@text and @json write the input as text and as JSON', () => {
  assert.deepEqual(run('@text', 'hello'), ['hello']);
  assert.deepEqual(run('@text', 5), ['5']);
  assert.deepEqual(run('@text', true), ['true']);
  assert.deepEqual(run('@text', null), ['null']);
  assert.deepEqual(run('@text', [1, 'a']), ['[1,"a"]']);
  assert.deepEqual(run('@text', { a: 1 }), ['{"a":1}']);
  assert.deepEqual(run('@json', 'hello'), ['"hello"']);
  assert.deepEqual(run('@json', 5), ['5']);
  assert.deepEqual(run('@json', [1, 'a']), ['[1,"a"]']);
  assert.deepEqual(run('@json', { a: 1 }), ['{"a":1}']);
  assert.deepEqual(run('@json', null), ['null']);
  assert.deepEqual(run('@text', 1e21), ['1e+21']);
  assert.deepEqual(run('@json', 1e21), ['1e+21']);
});

test('@html escapes the five characters', () => {
  assert.deepEqual(run('@html', '<b>&"\'</b>'), ['&lt;b&gt;&amp;&quot;&apos;&lt;/b&gt;']);
  assert.deepEqual(run('@html', 'plain'), ['plain']);
  assert.deepEqual(run('@html', 5), ['5']);
  assert.deepEqual(run('@html', '<script>hax</script>'), ['&lt;script&gt;hax&lt;/script&gt;']);
  assert.deepEqual(run('@html "<b>\\(.)</b>"', '<script>hax</script>'), ['<b>&lt;script&gt;hax&lt;/script&gt;</b>']);
  assert.deepEqual(run('@html "<b>\\(.)</b>"', 5), ['<b>5</b>']);
});

test('@uri percent-encodes, @urid percent-decodes', () => {
  assert.deepEqual(run('@uri', 'μ'), ['%CE%BC']);
  assert.deepEqual(run('@uri', 'a b/c?d=e&f+g'), ['a%20b%2Fc%3Fd%3De%26f%2Bg']);
  assert.deepEqual(run('@uri', 'ABCabc012-_.~'), ['ABCabc012-_.~']);
  assert.deepEqual(run('@uri', '😀'), ['%F0%9F%98%80']);
  assert.deepEqual(run('@uri', '%'), ['%25']);
  assert.deepEqual(run('@uri', '\n'), ['%0A']);
  assert.deepEqual(run('@uri', ''), ['']);
  assert.deepEqual(run('@uri', 5), ['5']);
  assert.deepEqual(run('@urid', '%CE%BC'), ['μ']);
  assert.deepEqual(run('@urid', '%ce%bc'), ['μ']);
  assert.deepEqual(run('@urid', '%F0%9F%98%80'), ['😀']);
  assert.deepEqual(run('@urid', '%25'), ['%']);
  assert.deepEqual(run('@urid', '%2f'), ['/']);
  assert.deepEqual(run('@urid', '%00'), ['\0']);
  assert.deepEqual(run('@urid', 'a+b'), ['a+b']);
  assert.deepEqual(run('@urid', '5'), ['5']);
  assert.deepEqual(run('@urid', ''), ['']);
  assert.deepEqual(run('@urid', 'plain'), ['plain']);
  assert.deepEqual(run('@uri | @urid', 'a b/c μ 😀'), ['a b/c μ 😀']);
  assert.deepEqual(run('@urid | @uri', '%CE%BC'), ['%CE%BC']);
});

test('@urid fails on an input that is not a valid URI encoding', () => {
  fails('@urid', '%', 'string ("%") is not a valid uri encoding');
  fails('@urid', '%2', 'string ("%2") is not a valid uri encoding');
  fails('@urid', '%zz', 'string ("%zz") is not a valid uri encoding');
  fails('@urid', '%FF', 'string ("%FF") is not a valid uri encoding');
  fails('@urid', '%C3%28', 'string ("%C3%28") is not a valid uri encoding');
  fails('@urid', '%E2%82', 'string ("%E2%82") is not a valid uri encoding');
  fails('@urid', '%C0%80', 'string ("%C0%80") is not a valid uri encoding');
  fails('@urid', '%ED%A0%80', 'string ("%ED%A0%80") is not a valid uri encoding');
  fails('@urid', '%F4%90%80%80', 'string ("%F4%90%80%80") is not a valid uri encoding');
  fails('@urid', '%G0', 'string ("%G0") is not a valid uri encoding');
  assert.deepEqual(run('try @urid catch .', '%FF'), ['string ("%FF") is not a valid uri encoding']);
});

test('an unknown format is a runtime error, not a compile error', () => {
  fails('@bogus', 1, 'bogus is not a valid format');
  assert.deepEqual(run('if false then @bogus else 1 end', null), [1]);
  assert.deepEqual(run('try @bogus catch .', 1), ['bogus is not a valid format']);
  fails('@text, @bogus', 1, 'bogus is not a valid format');
});

test('format(f) applies each format its argument names', () => {
  assert.deepEqual(run('format("json")', [1, 'a']), ['[1,"a"]']);
  assert.deepEqual(run('format("text")', [1, 'a']), ['[1,"a"]']);
  assert.deepEqual(run('format("json","text")', [1, 'a']), ['[1,"a"]', '[1,"a"]']);
  assert.deepEqual(run('format("html")', '<b>'), ['&lt;b&gt;']);
  assert.deepEqual(run('format("uri")', 'μ'), ['%CE%BC']);
  assert.deepEqual(run('format("urid")', '%CE%BC'), ['μ']);
  assert.deepEqual(run('format(empty)', 5), []);
  fails('format("bogus")', 1, 'bogus is not a valid format');
  fails('format("@json")', 1, '@json is not a valid format');
  fails('format(5)', 1, 'number (5) is not a valid format');
  fails('format(null)', 1, 'null (null) is not a valid format');
  fails('format(.)', [1], 'array ([1]) is not a valid format');
  assert.deepEqual(run('try format("bogus") catch .', 1), ['bogus is not a valid format']);
});

test('a format next to a string is a template, and a field suffix applies to the format', () => {
  assert.deepEqual(run('@json"x"', 5), ['x']);
  assert.deepEqual(run('@text"\\(.)"', 5), ['5']);
  assert.deepEqual(run('@uri"\\(.)"', 'μ'), ['%CE%BC']);
  fails('@text.a', 'x', 'Cannot index string with string ("a")');
  compileFails('.a @text');
});
