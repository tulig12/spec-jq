// L41-group-by (claim group G03-sorting): the builtin group_by(f). It sorts the input by the key, every output of
// f, then groups the elements whose keys compare equal, in that order. Its row is in DESIGN.md "Leaves".

import { typeError2 } from '../core/messages.js';
import { defineBuiltin } from '../core/registry.js';
import { compare } from '../eval/compare.js';
import { keyedValues, orderByKeys } from './sort/keyed.js';

function* groupBy(input, args, _env) {
  const { values, keys } = keyedValues(input, args[0]);
  if (!Array.isArray(input)) throw typeError2(input, keys, 'cannot be sorted, as they are not both arrays');
  const order = orderByKeys(keys);
  const groups = [];
  for (const index of order) {
    const last = groups[groups.length - 1];
    if (last !== undefined && compare(keys[last[0]], keys[index]) === 0) last.push(index);
    else groups.push([index]);
  }
  yield groups.map((group) => group.map((index) => values[index]));
}

defineBuiltin({ name: 'group_by', arity: 1, gen: groupBy });
