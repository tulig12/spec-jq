// L43-min-max (claim group G03-sorting): the builtins min, max, min_by(f) and max_by(f). The plain pair scans from
// the first element, so min takes the first of equal minima and max the last of equal maxima; the _by pair scans
// the keys the same way. An empty array answers null. Its row is in DESIGN.md "Leaves".

import { typeError2 } from '../core/messages.js';
import { defineBuiltin } from '../core/registry.js';
import { compare } from '../eval/compare.js';
import { keyedValues } from './sort/keyed.js';

function extremes(input, better) {
  if (!Array.isArray(input)) throw typeError2(input, input, 'cannot be iterated over');
  if (input.length === 0) return null;
  let best = input[0];
  for (let i = 1; i < input.length; i += 1) {
    if (better(compare(input[i], best))) best = input[i];
  }
  return best;
}

function* extremesBy(input, args, _env, better) {
  const { values, keys } = keyedValues(input, args[0]);
  if (!Array.isArray(input)) throw typeError2(input, keys, 'cannot be iterated over');
  if (values.length === 0) {
    yield null;
    return;
  }
  let best = 0;
  for (let i = 1; i < values.length; i += 1) {
    if (better(compare(keys[i], keys[best]))) best = i;
  }
  yield values[best];
}

defineBuiltin({ name: 'min', arity: 0, fn: (input) => extremes(input, (c) => c < 0) });
defineBuiltin({ name: 'max', arity: 0, fn: (input) => extremes(input, (c) => c > 0) });
defineBuiltin({ name: 'min_by', arity: 1, gen: (input, args, env) => extremesBy(input, args, env, (c) => c < 0) });
defineBuiltin({ name: 'max_by', arity: 1, gen: (input, args, env) => extremesBy(input, args, env, (c) => c >= 0) });
