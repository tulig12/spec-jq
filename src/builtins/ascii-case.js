// L53-ascii-case (claim group G06-codepoints): the builtins ascii_downcase and ascii_upcase. Only the ASCII letters
// move; every other code point, accented or astral, stays as it is. Its row is in DESIGN.md "Leaves".

import { JqError } from '../core/errors.js';
import { defineBuiltin } from '../core/registry.js';

function asciiCase(input, lower) {
  if (typeof input !== 'string') throw new JqError('explode input must be a string');
  let out = '';
  for (let i = 0; i < input.length; i += 1) {
    const code = input.charCodeAt(i);
    if (lower && code >= 65 && code <= 90) out += String.fromCharCode(code + 32);
    else if (!lower && code >= 97 && code <= 122) out += String.fromCharCode(code - 32);
    else out += input[i];
  }
  return out;
}

defineBuiltin({ name: 'ascii_downcase', arity: 0, fn: (input) => asciiCase(input, true) });
defineBuiltin({ name: 'ascii_upcase', arity: 0, fn: (input) => asciiCase(input, false) });
