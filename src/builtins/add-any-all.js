// L33-add-any-all: the builtins add, add(f), any, any(c), any(g; c), all, all(c) and
// all(g; c) (DESIGN.md "Leaves"). The seed's stub: everything it registers throws this
// leaf's not-implemented JqError; the leaf's pull request replaces it whole.
//
// add is reduce's fold with `+`: add/0 folds the input's entries from null, add(f) folds
// the outputs of f on the whole input from null (f runs on the input, not on each entry).
// any and all are one short-circuit quantifier: `want` on the first condition output whose
// truthiness is `want`, else the opposite once every value is tried. The condition runs
// only until the answer is known, so an error after the deciding output never fires.

import { evaluate } from '../core/eval.js';
import { defineBuiltin } from '../core/registry.js';
import { truthy } from '../core/value.js';
import { add } from '../eval/additive.js';
import { entriesOf } from '../eval/iterate.js';

/** The values `.[]` walks, in order. */
function valuesOf(input) {
  return entriesOf(input).map(([, value]) => value);
}

/** The fold of `values` with `+`, from null: null for none, the shared error otherwise. */
function* foldAdd(values) {
  let acc = null;
  for (const value of values) acc = add(acc, value);
  yield acc;
}

/**
 * The single boolean any/all yields: `want` on the first condition output whose truthiness
 * is `want`, else the opposite once every value is tried.
 */
function* quantify(values, test, want) {
  for (const value of values) {
    for (const out of test(value)) {
      if (truthy(out) === want) {
        yield want;
        return;
      }
    }
  }
  yield !want;
}

defineBuiltin({ name: 'add', arity: 0, gen: function* (input) { yield* foldAdd(valuesOf(input)); } });
defineBuiltin({ name: 'add', arity: 1, gen: function* (input, args) { yield* foldAdd(evaluate(args[0].node, input, args[0].env)); } });
defineBuiltin({ name: 'any', arity: 0, gen: function* (input) { yield* quantify(valuesOf(input), (value) => [value], true); } });
defineBuiltin({ name: 'any', arity: 1, gen: function* (input, args) { yield* quantify(valuesOf(input), (value) => evaluate(args[0].node, value, args[0].env), true); } });
defineBuiltin({ name: 'any', arity: 2, gen: function* (input, args) { yield* quantify(evaluate(args[0].node, input, args[0].env), (value) => evaluate(args[1].node, value, args[1].env), true); } });
defineBuiltin({ name: 'all', arity: 0, gen: function* (input) { yield* quantify(valuesOf(input), (value) => [value], false); } });
defineBuiltin({ name: 'all', arity: 1, gen: function* (input, args) { yield* quantify(valuesOf(input), (value) => evaluate(args[0].node, value, args[0].env), false); } });
defineBuiltin({ name: 'all', arity: 2, gen: function* (input, args) { yield* quantify(evaluate(args[0].node, input, args[0].env), (value) => evaluate(args[1].node, value, args[1].env), false); } });
