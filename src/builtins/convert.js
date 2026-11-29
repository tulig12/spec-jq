// L48-convert: the builtins tostring, tojson, tonumber and toboolean. Its row is in DESIGN.md "Leaves". jq
// defines tostring through tojson in src/builtin.jq (`def tostring: if type == "string" then . else tojson end`),
// and tojson is the C printer (jv_dump), so both write a value's compact JSON text. tonumber and toboolean parse
// a string (or pass a number/boolean through) and raise jq's `cannot be parsed as a ...` type error otherwise.
// Number-literal preservation is wave 4: a number is written as formatNumber of the double, exactly as core
// dump does, never as the literal text jq 1.8.2 keeps.

import { formatNumber, formatString } from '../core/dump.js';
import { LiteralNumber } from '../core/literal.js';
import { typeError } from '../core/messages.js';
import { defineBuiltin } from '../core/registry.js';

/** The deepest value jq prints: a value nested 10001 deep is written, one at 10002 is replaced by the marker
 * below (jq 1.8.2, `tojson` and plain output alike, probed against the reference binary). */
const MAX_DEPTH = 10001;
const TOO_DEEP = '<skipped: too deep>';

/** The compact JSON text of a scalar value, or null when `value` is an array or an object. */
function scalarText(value) {
  if (value === null) return 'null';
  if (typeof value === 'boolean') return value ? 'true' : 'false';
  if (typeof value === 'string') return formatString(value);
  if (typeof value === 'number') return formatNumber(value);
  if (value instanceof LiteralNumber) return value.text;
  return null;
}

/**
 * The compact JSON text of `value`, exactly as core `dump` writes it, except a value nested deeper than
 * MAX_DEPTH is replaced by `<skipped: too deep>`. Iterative, not recursive: a value 10002 deep would overflow
 * the call stack if serialised by a function calling itself once per level.
 */
function dumpLimited(value) {
  const parts = [];
  const stack = [{ value, depth: 1 }];
  while (stack.length > 0) {
    const item = stack.pop();
    if (typeof item === 'string') {
      parts.push(item);
      continue;
    }
    if (item.depth > MAX_DEPTH) {
      parts.push(TOO_DEEP);
      continue;
    }
    const text = scalarText(item.value);
    if (text !== null) {
      parts.push(text);
      continue;
    }
    if (Array.isArray(item.value)) {
      stack.push(']');
      for (let i = item.value.length - 1; i >= 0; i -= 1) {
        stack.push({ value: item.value[i], depth: item.depth + 1 });
        if (i > 0) stack.push(',');
      }
      stack.push('[');
      continue;
    }
    const keys = Object.keys(item.value);
    stack.push('}');
    for (let i = keys.length - 1; i >= 0; i -= 1) {
      stack.push({ value: item.value[keys[i]], depth: item.depth + 1 });
      stack.push(':');
      stack.push(formatString(keys[i]));
      if (i > 0) stack.push(',');
    }
    stack.push('{');
  }
  return parts.join('');
}

function tostring(input) {
  if (typeof input === 'string') return input;
  return dumpLimited(input);
}

function tojson(input) {
  return dumpLimited(input);
}

/** jq's number grammar for `tonumber`: an optional sign, then digits with an optional fraction
 * (`[0-9]+(\.[0-9]*)?`) or a leading-point fraction (`\.[0-9]+`), then an optional exponent. No whitespace,
 * no hex, no underscores, no trailing junk: " 1", "1 ", "0x10", "1e", "1..2" are all refused. */
const NUMBER_TEXT = /^[+-]?(?:[0-9]+(?:\.[0-9]*)?|\.[0-9]+)(?:[eE][+-]?[0-9]+)?$/;
/** The words jq also parses as numbers, case-insensitively, with an optional sign: "inf", "infinity", "nan". */
const SPECIAL_TEXT = /^[+-]?(?:inf(?:inity)?|nan)$/i;

function tonumber(input) {
  if (typeof input === 'number') return input;
  if (typeof input === 'string') {
    if (NUMBER_TEXT.test(input)) return Number(input);
    if (SPECIAL_TEXT.test(input)) {
      const lower = input.toLowerCase();
      if (lower.includes('nan')) return NaN;
      return lower[0] === '-' ? -Infinity : Infinity;
    }
  }
  throw typeError(input, 'cannot be parsed as a number');
}

function toboolean(input) {
  if (typeof input === 'boolean') return input;
  if (input === 'true') return true;
  if (input === 'false') return false;
  throw typeError(input, 'cannot be parsed as a boolean');
}

defineBuiltin({ name: 'tostring', arity: 0, fn: tostring });
defineBuiltin({ name: 'tojson', arity: 0, fn: tojson });
defineBuiltin({ name: 'tonumber', arity: 0, fn: tonumber });
defineBuiltin({ name: 'toboolean', arity: 0, fn: toboolean });
