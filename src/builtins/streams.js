// L77-streams: the builtins tostream, fromstream(f) and truncate_stream(f) (DESIGN.md "Leaves"),
// after jq-1.8.2's src/builtin.jq (`def truncate_stream`, `def fromstream`, `def tostream`), checked
// against the jq-1.8.2 binary. Built on the landed leaves: setPath (L28), compare (L11), entriesOf
// (L26's paths), indexValue/sliceValue (L06), add (L09) and length (L04).

import { Env } from '../core/env.js';
import { evaluate } from '../core/eval.js';
import { defineBuiltin } from '../core/registry.js';
import { newObject } from '../core/value.js';
import { indexValue, sliceValue } from '../eval/access.js';
import { add } from '../eval/additive.js';
import { compare } from '../eval/compare.js';
import { entriesOf } from '../eval/iterate.js';
import { setPath } from '../eval/setpath.js';

const lengthCall = { kind: 'Call', name: 'length', args: [] };
const builtinEnv = Env.empty();

// jq's length, through the landed builtin, so a boolean still raises and a number is its absolute value.
function jqLength(value) {
  const [length] = evaluate(lengthCall, value, builtinEnv);
  return length;
}

// tostream: a post-order walk. A leaf, or an empty container, is the pair [path, value]; a non-empty
// container is its children first, then one close marker [lastChildPath] — a one-element array holding
// the path of the container's last child. So [1,2] is [[0],1], [[1],2], [[1]], and [] is [[[], []]].
function* walkStream(value, path) {
  const isContainer = Array.isArray(value) || (value !== null && typeof value === 'object');
  if (!isContainer) {
    yield [path, value];
    return;
  }
  const children = [...entriesOf(value)];
  if (children.length === 0) {
    yield [path, value];
    return;
  }
  let lastChildPath = null;
  for (const [key, child] of children) {
    const childPath = [...path, key];
    yield* walkStream(child, childPath);
    lastChildPath = childPath;
  }
  yield [lastChildPath];
}

function* tostream(input) {
  yield* walkStream(input, []);
}

// fromstream: jq's definition, literally, with the state {x, e} kept as an object and setPath doing the
// setting, so a setpath error (a scalar that is not null, an out-of-bounds negative index) surfaces exactly
// as jq's does. For each pair the filter yields: if the state already emitted, reset it; a pair of length
// two sets e from whether its path is empty and writes its value at that path; any other pair sets e from
// whether its first element is a one-element path; then, if e, the accumulated value is emitted. A stream
// with no close marker therefore emits nothing at all.
function* fromstream(input, args) {
  const filter = args[0];
  const fresh = () => {
    const state = newObject();
    state.x = null;
    state.e = false;
    return state;
  };
  let state = fresh();
  for (const pair of evaluate(filter.node, input, filter.env)) {
    if (state.e) state = fresh();
    if (jqLength(pair) === 2) {
      const path = indexValue(pair, 0);
      state = setPath(state, ['e'], jqLength(path) === 0);
      state = setPath(state, add(['x'], path), indexValue(pair, 1));
    } else {
      const path = indexValue(pair, 0);
      state = setPath(state, ['e'], jqLength(path) === 1);
    }
    if (state.e) yield state.x;
  }
}

// truncate_stream: the input is the number of leading path elements to strip, and the filter runs on
// null (the `null | stream` in jq's definition), which is why `truncate_stream(paths)` and
// `truncate_stream(["a"])` on an object input emit nothing. For each pair the filter yields, if the length
// of its path is greater than the input in jq's total order, the pair is emitted with its path sliced from
// the input on; anything else is dropped.
function* truncateStream(input, args) {
  const filter = args[0];
  for (const pair of evaluate(filter.node, null, filter.env)) {
    const path = indexValue(pair, 0);
    if (compare(jqLength(path), input) > 0) {
      yield setPath(pair, [0], sliceValue(path, input, null));
    }
  }
}

defineBuiltin({ name: 'tostream', arity: 0, gen: tostream });
defineBuiltin({ name: 'fromstream', arity: 1, gen: fromstream });
defineBuiltin({ name: 'truncate_stream', arity: 1, gen: truncateStream });
