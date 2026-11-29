// L40-sort (claim group G03-sorting): the shared key step of the _by builtins. A leaf's main file imports this
// from its private directory; the group claims it whole, so the other leaves of G03 import it too.

import { evaluate } from '../../core/eval.js';
import { entriesOf } from '../../eval/iterate.js';
import { compare } from '../../eval/compare.js';

/**
 * The [value, key] pairs of `input` under filter `arg`: the values `.[]` walks, in order, each key every output
 * of the filter on that value, in order. jq's error for a value that cannot be iterated, and the filter's own
 * error, whichever comes first.
 */
export function keyedValues(input, arg) {
  const values = entriesOf(input).map(([, value]) => value);
  const keys = values.map((value) => [...evaluate(arg.node, value, arg.env)]);
  return { values, keys };
}

/** The indices of `keys` in jq's order: stable, by jq's total order. */
export function orderByKeys(keys) {
  const order = keys.map((_, index) => index);
  order.sort((a, b) => compare(keys[a], keys[b]));
  return order;
}
