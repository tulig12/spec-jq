// L73-sub-gsub: sub and gsub with two and three arguments. Every expected value is what jq-1.8.2 answers.
// The replacement filter runs once per match on that match's capture object (the named captures as an object,
// an unmatched one null, a repeated name keeping its last value), and its outputs are laid down in parallel
// by index, never crossed; no match, or no replacement output at all, yields the input unchanged.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { jq } from '../src/index.js';

const run = (filter, input) => [...jq(filter, input)];
const gives = (filter, input, ...outputs) => assert.deepEqual(run(filter, input), outputs);
const fails = (filter, input, value) => assert.throws(() => run(filter, input), (e) => e.name === 'JqError' && e.value === value);

test('sub replaces the first match, gsub every match', () => {
  gives('sub("a"; "X")', 'banana', 'bXnana');
  gives('gsub("a"; "X")', 'banana', 'bXnXnX');
  gives('sub("z"; "X")', 'banana', 'banana');
  gives('gsub("z"; "X")', 'banana', 'banana');
  gives('sub("a+"; "X")', 'banana', 'bXnana');
  gives('gsub("a+"; "X")', 'banana', 'bXnXnX');
  gives('sub("a"; "X")', 'a', 'X');
  gives('gsub("a"; "X")', 'a', 'X');
  gives('sub("a$"; "X")', 'banana', 'bananX');
  gives('gsub("aa"; "X")', 'aaaa', 'XX');
  gives('gsub("aba"; "X")', 'ababa', 'Xba');
});

test('the flags argument, including g in sub/3', () => {
  gives('sub("a"; "X"; "i")', 'BANANA', 'BXNANA');
  gives('gsub("a"; "X"; "i")', 'BANANA', 'BXNXNX');
  gives('sub("a"; "X"; "g")', 'banana', 'bXnXnX');
  gives('sub("a"; "X"; null)', 'banana', 'bXnana');
  gives('gsub("a"; "X"; "g")', 'banana', 'bXnXnX');
  gives('gsub("a"; "X"; "gi")', 'BANANA', 'BXNXNX');
  gives('sub("a"; "X"; "i", "g")', 'BANANA', 'BXNANA', 'BANANA');
  gives('gsub("a"; "X"; "i", "g")', 'BANANA', 'BXNXNX', 'BANANA');
  gives('sub("a"; "X"; "")', 'banana', 'bXnana');
  gives('gsub("a"; "X"; "")', 'banana', 'bXnXnX');
  gives('sub("a b"; "X"; "x")', 'ab', 'X');
  gives('sub("a b"; "X"; "x")', 'a b', 'a b');
  gives('sub("a"; "X"; "l")', 'banana', 'bXnana');
  fails('sub("a"; "X"; 1)', 'banana', 'number (1) is not a string');
  fails('sub("a"; "X"; ["i"])', 'banana', 'array (["i"]) is not a string');
  fails('sub("a"; "X"; "q")', 'banana', 'q is not a valid modifier string');
  fails('gsub("a"; "X"; 1)', 'banana', 'number (1) and string ("g") cannot be added');
});

test('the regex argument and the input must be strings', () => {
  fails('sub(1; "X")', 'banana', 'number (1) is not a string');
  fails('sub(["a", "i"]; "X")', 'BANANA', 'array (["a","i"]) is not a string');
  fails('sub("a"; "X")', 1, 'number (1) cannot be matched, as it is not a string');
  fails('sub("a"; "X")', null, 'null (null) cannot be matched, as it is not a string');
  fails('sub("a"; "X")', ['a'], 'array (["a"]) cannot be matched, as it is not a string');
  fails('sub("a"; "X")', { a: 1 }, 'object ({"a":1}) cannot be matched, as it is not a string');
});

test('the replacement sees the capture object, not the match object', () => {
  gives('sub("(?<x>b)"; .x)', 'abc', 'abc');
  gives('sub("(?<x>b)"; .string)', 'abc', 'ac');
  gives('sub("(?<x>b)"; .offset)', 'abc', 'ac');
  gives('sub("b"; .string)', 'abc', 'ac');
  gives('sub("(?<x>b)(?<y>c)"; .y)', 'abc', 'ac');
  gives('sub("(?<x>b)(?<x>c)"; .x)', 'abc', 'ac');
  gives('sub("(?<x>b)?"; .x)', 'abc', 'abc');
  gives('sub("(?<x>z)?a"; .x // "dflt")', 'banana', 'bdfltnana');
  gives('sub("(?<x>a)"; .x // "dflt")', 'banana', 'banana');
  gives('sub("(?<x>z)?a"; "Q\\(.x)Q")', 'banana', 'bQnullQnana');
  gives('sub("[^a-z]*(?<x>[a-z]+)"; "Z\\(.x)")', '123abc', 'Zabc');
  gives('gsub("(?<x>[a-z])"; "[\\(.x)]")', 'abc', '[a][b][c]');
  gives('sub("a"; "pre" + .string + "post")', 'banana', 'bprepostnana');
  fails('sub("(?<x>b)"; .)', 'abc', 'string ("a") and object ({"x":"b"}) cannot be added');
  fails('sub("b"; .)', 'abc', 'string ("a") and object ({}) cannot be added');
  fails('sub("(?<x>b)?"; .)', 'abc', 'string ("") and object ({"x":null}) cannot be added');
});

test('a replacement that yields a stream lays its outputs down in parallel', () => {
  gives('sub("a"; "X", "Y")', 'banana', 'bXnana', 'bYnana');
  gives('gsub("a"; "X", "Y")', 'banana', 'bXnXnX', 'bYnYnY');
  gives('gsub("(?<x>[a-z])"; .x, "Z")', 'abc', 'abc', 'ZZZ');
  gives('gsub("(?<x>[a-z])"; .x, .x + "!")', 'abc', 'abc', 'a!b!c!');
  gives('gsub("(?<x>[ab])"; if .x == "a" then ("X", "Y") else "Z" end)', 'ab', 'XZ', 'Y');
  gives('gsub("(?<x>[ab])"; if .x == "a" then ("X", "Y") else "Z" end)', 'ba', 'ZX', 'Y');
  gives('sub("a"; "X", "Y"; "g")', 'banana', 'bXnXnX', 'bYnYnY');
  gives('gsub("a"; "X", "Y"; "i")', 'BANANA', 'BXNXNX', 'BYNYNY');
});

test('a replacement that yields nothing leaves the input unchanged', () => {
  gives('sub("a"; empty)', 'banana', 'banana');
  gives('gsub("a"; empty)', 'banana', 'banana');
  gives('sub("a"; if false then "X" else empty end)', 'banana', 'banana');
  gives('gsub("(?<x>a)"; if .x == "a" then "X" else empty end)', 'banana', 'bXnXnX');
  gives('sub("a"; .x)', 'banana', 'bnana');
  gives('gsub("a"; .x)', 'banana', 'bnn');
});

test('a non-string replacement is joined with +, so it errors unless it is null', () => {
  gives('sub("a"; null)', 'banana', 'bnana');
  gives('sub("a"; "")', 'banana', 'bnana');
  gives('gsub("a"; "")', 'banana', 'bnn');
  fails('sub("a"; 5)', 'banana', 'string ("b") and number (5) cannot be added');
  fails('gsub("a"; 5)', 'banana', 'string ("b") and number (5) cannot be added');
  fails('sub("a"; true)', 'banana', 'string ("b") and boolean (true) cannot be added');
  fails('sub("a"; [1, 2])', 'banana', 'string ("b") and array ([1,2]) cannot be added');
  fails('sub("a"; {k: 1})', 'banana', 'string ("b") and object ({"k":1}) cannot be added');
  fails('sub("a"; .string | ascii_upcase)', 'banana', 'explode input must be a string');
});

test('empty matches are replaced where match finds them', () => {
  gives('sub("a*"; "X")', 'bbb', 'Xbbb');
  gives('gsub("a*"; "X")', 'bbb', 'XbXbXbX');
  gives('sub("a*"; "X")', 'aaa', 'X');
  gives('gsub("a*"; "X")', 'aaa', 'XX');
  gives('sub(""; "X")', 'ab', 'Xab');
  gives('gsub(""; "X")', 'ab', 'XaXbX');
  gives('sub(""; "X")', '', 'X');
  gives('gsub(""; "X")', '', 'X');
  gives('sub("b*"; "X")', 'ab', 'Xab');
  gives('gsub("b*"; "X")', 'ab', 'XaXX');
  gives('gsub("a?"; "X")', 'ba', 'XbXX');
  gives('sub("^"; "X")', 'ab', 'Xab');
  gives('gsub("^"; "X")', 'ab', 'Xab');
  gives('sub("$"; "X")', 'ab', 'abX');
  gives('gsub("$"; "X")', 'ab', 'abX');
  gives('gsub("a|"; "X")', 'ba', 'XbXX');
});

test('the regex argument may yield several values, and so may the flags', () => {
  gives('sub("a", "b"; "X")', 'ab', 'Xb', 'aX');
  gives('gsub("a", "b"; "X")', 'ab', 'Xb', 'aX');
  gives('sub("a","b"; "X"; "i","g")', 'AB', 'XB', 'AB', 'AX', 'AB');
});

test('code-point offsets: astral characters and combining marks', () => {
  gives('sub("a"; "X")', '😀a😀', '😀X😀');
  gives('gsub("😀"; "X")', '😀a😀', 'XaX');
  gives('sub("é"; "X")', 'café', 'cafX');
  gives('gsub("."; "X")', 'aé😀', 'XXX');
  gives('sub("."; .string)', 'aé😀', 'é😀');
  gives('gsub("."; .string)', 'aé😀', '');
  gives('sub("a"; "😀")', 'banana', 'b😀nana');
});

test('errors in the replacement filter propagate, and a matchless input is untouched', () => {
  fails('sub("a"; error("boom"))', 'banana', 'boom');
  fails('gsub("a"; error("boom"))', 'banana', 'boom');
  gives('sub("z"; error("boom"))', 'banana', 'banana');
  gives('gsub("z"; error("boom"))', 'banana', 'banana');
  fails('sub("a"; sub("a"; "X"))', 'banana', 'object ({}) cannot be matched, as it is not a string');
  gives('sub("a"; "b" | sub("b"; "X"))', 'banana', 'bXnana');
});
