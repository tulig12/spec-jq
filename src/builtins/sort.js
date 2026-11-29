// L40-sort (claim group G03-sorting): the builtins sort and sort_by(f), stable, by every output of f. Its row is in
// DESIGN.md "Leaves". jq-1.8.2's order is src/eval/compare.js: null < false < true < numbers < strings < arrays <
// objects, NaN below every number and never equal to anything, so two NaNs keep their places.

import { typeError, typeError2 } from '../core/messages.js';
import { defineBuiltin } from '../core/registry.js';
import { compare } from '../eval/compare.js';
import { keyedValues, orderByKeys } from './sort/keyed.js';

function sort(input) {
  if (!Array.isArray(input)) throw typeError(input, 'cannot be sorted, as it is not an array');
  return [...input].sort(compare);
}

function* sortBy(input, args, _env) {
  const { values, keys } = keyedValues(input, args[0]);
  if (!Array.isArray(input)) throw typeError2(input, keys, 'cannot be sorted, as they are not both arrays');
  yield orderByKeys(keys).map((index) => values[index]);
}

defineBuiltin({ name: 'sort', arity: 0, fn: sort });
defineBuiltin({ name: 'sort_by', arity: 1, gen: sortBy });
