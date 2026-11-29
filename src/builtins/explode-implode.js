// L52-explode-implode (claim group G06-codepoints): the builtins explode and implode, code points. explode gives
// each code point of the string; implode builds a string from code points, truncating each number toward zero and
// writing U+FFFD for one out of range, negative, or a lone surrogate. Its row is in DESIGN.md "Leaves".

import { JqError } from '../core/errors.js';
import { describe } from '../core/messages.js';
import { defineBuiltin } from '../core/registry.js';

function explode(input) {
  if (typeof input !== 'string') throw new JqError('explode input must be a string');
  return Array.from(input, (ch) => ch.codePointAt(0));
}

function implode(input) {
  if (!Array.isArray(input)) throw new JqError('implode input must be an array');
  let out = '';
  for (const value of input) {
    if (typeof value !== 'number' || Number.isNaN(value)) {
      throw new JqError(`${describe(value)} can't be imploded, unicode codepoint needs to be numeric`);
    }
    const code = Math.trunc(value);
    out += code >= 0 && code <= 0x10ffff && (code < 0xd800 || code > 0xdfff)
      ? String.fromCodePoint(code)
      : '�';
  }
  return out;
}

defineBuiltin({ name: 'explode', arity: 0, fn: explode });
defineBuiltin({ name: 'implode', arity: 0, fn: implode });
