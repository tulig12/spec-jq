// L22-foreach: `foreach SOURCE as PATTERNS (INIT; UPDATE)` and `(INIT; UPDATE; EXTRACT)`
// (DESIGN.md "Leaves"). The seed's stub: everything it registers throws this leaf's
// not-implemented JqError; the leaf's pull request replaces it whole. The loop is reduce's
// (L17), with one yield per UPDATE output instead of one per INIT output: the source re-runs
// for each INIT output, the accumulator starts at the INIT value, and after each UPDATE
// output the EXTRACT runs on the new accumulator in the bound scope — so the EXTRACT sees
// the pattern variables, and a two-expression form yields the accumulator itself. One place
// it is NOT reduce's loop: reduce runs the source on null for every INIT output after the
// first (and errors on it), while foreach runs the source on the input every time
// (`foreach .[] as $x (0, 1; . + $x)` on [1, 2] is [1, 3, 2, 4]).

import { evaluate } from '../core/eval.js';
import { bindPatterns } from '../core/patterns.js';
import { defineNode, defineSyntax } from '../core/registry.js';
import { BINDING_POWER } from '../core/syntax.js';
import { parseBinder } from './variables.js';

function parseForeach(p) {
  const source = p.parseExpr(BINDING_POWER.as.bp);
  p.expect('as');
  const binder = parseBinder(p);
  p.expect('(');
  const init = p.parseQuery();
  p.expect(';');
  const update = p.withScope(binder.scope, () => p.parseQuery());
  let extract = null;
  if (p.accept(';')) extract = p.withScope(binder.scope, () => p.parseQuery());
  p.expect(')');
  return { kind: 'Foreach', source, patterns: binder.patterns, init, update, extract };
}

function* evaluateForeach(node, input, env) {
  for (const initVal of evaluate(node.init, input, env)) {
    let acc = initVal;
    for (const item of evaluate(node.source, input, env)) {
      yield* bindPatterns(node.patterns, item, env, function* (bound) {
        const prev = acc;
        acc = null;
        for (const nextVal of evaluate(node.update, prev, bound)) {
          acc = nextVal;
          if (node.extract === null) yield acc;
          else yield* evaluate(node.extract, acc, bound);
        }
      });
    }
  }
}

defineSyntax('prefix', 'foreach', parseForeach);
defineNode('Foreach', evaluateForeach);
