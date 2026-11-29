// L42-unique (claim group G03-sorting): the builtins unique and unique_by(f). Both sort first, then keep the first
// element of each run of equal values (or equal keys), in sorted order. Two NaNs are never equal, so both stay.
// Its row is in DESIGN.md "Leaves".

import { typeError, typeError2 } from '../core/messages.js';
import { defineBuiltin } from '../core/registry.js';
import { compare } from '../eval/compare.js';
import { keyedValues, orderByKeys } from './sort/keyed.js';

function unique(input) {
  if (!Array.isArray(input)) throw typeError(input, 'cannot be sorted, as it is not an array');
  const sorted = [...input].sort(compare);
  const out = [];
  for (const value of sorted) {
    if (out.length === 0 || compare(out[out.length - 1], value) !== 0) out.push(value);
  }
  return out;
}

function* uniqueBy(input, args, _env) {
  const { values, keys } = keyedValues(input, args[0]);
  if (!Array.isArray(input)) throw typeError2(input, keys, 'cannot be sorted, as they are not both arrays');
  const order = orderByKeys(keys);
  const kept = [];
  for (const index of order) {
    if (kept.length === 0 || compare(keys[kept[kept.length - 1]], keys[index]) !== 0) kept.push(index);
  }
  yield kept.map((index) => values[index]);
}

defineBuiltin({ name: 'unique', arity: 0, fn: unique });
defineBuiltin({ name: 'unique_by', arity: 1, gen: uniqueBy });
