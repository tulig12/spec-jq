// L46-indices (claim group G05-indices): the builtin indices(i), code point offsets on strings, positions on
// arrays. Any other input answers as jq's index does: the value at the key, or jq's error. Its row is in
// DESIGN.md "Leaves".

import { defineBuiltin } from '../core/registry.js';
import { indexValue } from '../eval/access.js';
import { arrayIndices, stringIndices } from './indices/search.js';

function indices(input, needle) {
  if (typeof input === 'string') {
    if (typeof needle !== 'string') return indexValue(input, needle);
    return stringIndices(input, needle);
  }
  if (Array.isArray(input)) return arrayIndices(input, needle);
  return indexValue(input, needle);
}

defineBuiltin({ name: 'indices', arity: 1, fn: indices });
