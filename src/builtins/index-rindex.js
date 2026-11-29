// L47-index-rindex (claim group G05-indices): the builtins index(i) and rindex(i), defined through indices: the
// first and the last position, or null where there is none. Any other input answers as jq's index does. Its row
// is in DESIGN.md "Leaves".

import { defineBuiltin } from '../core/registry.js';
import { indexValue } from '../eval/access.js';
import { arrayIndices, stringIndices } from './indices/search.js';

function pick(input, needle, fromEnd) {
  let found;
  if (typeof input === 'string') {
    if (typeof needle !== 'string') return indexValue(input, needle);
    found = stringIndices(input, needle);
  } else if (Array.isArray(input)) {
    found = arrayIndices(input, needle);
  } else {
    return indexValue(input, needle);
  }
  if (fromEnd) return found.length === 0 ? null : found[found.length - 1];
  return found.length === 0 ? null : found[0];
}

defineBuiltin({ name: 'index', arity: 1, fn: (input, needle) => pick(input, needle, false) });
defineBuiltin({ name: 'rindex', arity: 1, fn: (input, needle) => pick(input, needle, true) });
