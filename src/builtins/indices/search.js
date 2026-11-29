// L46-indices (claim group G05-indices): the search cores of indices, index and rindex. A leaf's main file imports
// these from its private directory; the group claims it whole, so L47 imports them too.

import { indexValue } from '../../eval/access.js';
import { equals } from '../../eval/compare.js';

/** Every code-point offset where `needle` starts in `input`, overlaps allowed; none for an empty needle. */
export function stringIndices(input, needle) {
  const chars = Array.from(input);
  const pattern = Array.from(needle);
  if (pattern.length === 0) return [];
  const out = [];
  for (let i = 0; i + pattern.length <= chars.length; i += 1) {
    let found = true;
    for (let j = 0; j < pattern.length; j += 1) {
      if (chars[i + j] !== pattern[j]) {
        found = false;
        break;
      }
    }
    if (found) out.push(i);
  }
  return out;
}

/**
 * Every position of `needle` in array `input`: where the needle's elements start, for an array needle (jq's
 * jv_array_indexes, an empty needle matching nowhere); where an element equals it, for any other needle.
 */
export function arrayIndices(input, needle) {
  if (Array.isArray(needle)) return indexValue(input, needle);
  const out = [];
  for (let i = 0; i < input.length; i += 1) {
    if (equals(input[i], needle)) out.push(i);
  }
  return out;
}
