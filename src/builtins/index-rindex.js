// L47-index-rindex (claim group G05-indices): the builtins index(i) and rindex(i), defined through indices: the
// first and the last position, or null where there is none. Any other input answers as jq's index does. Its row
// is in DESIGN.md "Leaves".

import { defineBuiltin } from '../core/registry.js';
import { indexValue, sliceValue } from '../eval/access.js';
import { arrayIndices, stringIndices } from './indices/search.js';

/** jq's indices dispatch (as L46 implements it): positions on strings/arrays, the value at the key otherwise. */
function indicesOf(input, needle) {
  if (typeof input === 'string') {
    if (typeof needle !== 'string') return indexValue(input, needle);
    return stringIndices(input, needle);
  }
  if (Array.isArray(input)) return arrayIndices(input, needle);
  return indexValue(input, needle);
}

/**
 * index(i) is indices(i) | .[0] and rindex(i) is indices(i) | .[-1:] | .[0] — jq's own shape, verified against
 * jq 1.8.2. On an object input indices answers the VALUE at the key, so index/rindex must take the first/last
 * element OF THAT VALUE (or jq's exact error), never the value itself: {"a":1} | index("a") errors
 * "Cannot index number with number (0)", and {"a":[3,true,0]} | rindex("a") is 0.
 */
function pick(input, needle, fromEnd) {
  const idxs = indicesOf(input, needle);
  if (fromEnd) return indexValue(sliceValue(idxs, -1, null), 0);
  return indexValue(idxs, 0);
}

defineBuiltin({ name: 'index', arity: 1, fn: (input, needle) => pick(input, needle, false) });
defineBuiltin({ name: 'rindex', arity: 1, fn: (input, needle) => pick(input, needle, true) });
