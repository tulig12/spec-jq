// L26-paths: path expressions, the builtins path(f), getpath(p), paths and paths(f), and path mode for `.`, `|`, `,`,
// access, slices, iteration, calls, `as` and def. Its row is in DESIGN.md "Leaves"; path mode is DESIGN.md "Path
// mode". Every rule here was probed against jq 1.8.2 (tools/jq182) and follows its answers, not the first guess:
//
//   - path(f) yields each path of f's outputs, lazily, and raises `Invalid path expression with result <value>` on
//     the first output that is no path of the input. getpath(p) in path mode yields the path of its argument prefixed
//     by the path the call itself stands on, and the value getpath reads there; a call on a non-path yields a non-path.
//   - paths yields every path of the input but the root, pre-order, containers included. paths(f) walks those paths
//     in the same order and yields a path once for each truthy output of f on the value there, f run to completion
//     for that path first, so an error of f yields nothing for the path and stops the walk.
//   - A non-path that reaches an index, a slice or an iteration raises jq's `Invalid path expression near attempt
//     to ...` error; an optional step still raises it, because it is not the step's own error (only its own
//     `Cannot index ...` / `Cannot iterate ...` is swallowed). A slice's path key is the {start, end} object its
//     bounds evaluate to, null for an open end.
//   - `E as P | Q` runs E in value mode and Q in path mode on the enclosing pair: a bound variable carries no path
//     of its own, so `$x` keeps the pair's path only where the identity rule keeps it (`path(.a | . as $x | $x)` is
//     `["a"]`, `path(.a as $x | $x)` raises). A def body, and a filter argument, run in path mode on the same pair.
//   - A node that makes a fresh value never keeps the input's path for a number or a string, however equal it is
//     (`1 | path(1)`, `1 | path(1 + 0)`, `"a" | path("\(.)")` all raise); null, true and false keep it when they are
//     the input's value (`true | path(. == true)` is `[]`). That is why Literal, Template and Binary have their own
//     path evaluators here, while Var, select and the other flow-through forms keep core/eval.js's identity rule.
//     The same split runs a builtin call without a `paths` generator: an fn builtin computes a fresh value
//     (`"string" | path(type)` raises, `[1,5] | path(min)` raises), a gen builtin yields values drawn from its
//     inputs (`1 | path(select(.))` is `[]`).

import { JqCompileError, JqError } from '../core/errors.js';
import { dumpTrunc } from '../core/dump.js';
import { evaluate, evaluatePaths } from '../core/eval.js';
import { bindPatterns } from '../core/patterns.js';
import { builtinOf, defineBuiltin, definePaths } from '../core/registry.js';
import { identical, isObject, newObject, truthy } from '../core/value.js';
import { indexValue, sliceValue } from './access.js';
import { callDefinition, sourceDefinition } from './call.js';
import { entriesOf } from './iterate.js';

// Whether `value` keeps the input's path when a node makes it fresh: never for a number or a string (jq's fresh
// double or string is never the input's, however equal), otherwise jq's identical (core/value.js).
function keepsPath(value, input) {
  if (typeof value === 'number' || typeof value === 'string') return false;
  return identical(value, input);
}

// The path-mode output of a node that runs in value mode and keeps the path only where keepsPath says so.
function* freshOutputs(node, pv, env) {
  for (const value of evaluate(node, pv.value, env)) {
    yield { path: keepsPath(value, pv.value) ? pv.path : null, value };
  }
}

function invalidElement(key, value) {
  return new JqError(`Invalid path expression near attempt to access element ${dumpTrunc(key)} of ${dumpTrunc(value)}`);
}

function invalidIterate(value) {
  return new JqError(`Invalid path expression near attempt to iterate through ${dumpTrunc(value)}`);
}

// The key jq's gen_slice_index builds for `.[from:to]`, the same object a path step carries.
function sliceKey(from, to) {
  const key = newObject();
  key.start = from;
  key.end = to;
  return key;
}

definePaths('Identity', function* identityPaths(_node, pv) {
  yield pv;
});

definePaths('Pipe', function* pipePaths(node, pv, env) {
  for (const mid of evaluatePaths(node.left, pv, env)) yield* evaluatePaths(node.right, mid, env);
});

definePaths('Comma', function* commaPaths(node, pv, env) {
  yield* evaluatePaths(node.left, pv, env);
  yield* evaluatePaths(node.right, pv, env);
});

// The key runs in value mode, outermost, and the target in path mode, as in value mode. A non-path target raises
// before its own error is ever tried, so an optional step still raises it.
definePaths('Index', function* indexPaths(node, pv, env) {
  for (const key of evaluate(node.key, pv.value, env)) {
    for (const target of evaluatePaths(node.target, pv, env)) {
      if (target.path === null) throw invalidElement(key, target.value);
      let out;
      try {
        out = indexValue(target.value, key);
      } catch (err) {
        if (node.optional && err instanceof JqError) continue;
        throw err;
      }
      yield { path: [...target.path, key], value: out };
    }
  }
});

definePaths('Slice', function* slicePaths(node, pv, env) {
  const OPEN = [null];
  for (const from of node.from === null ? OPEN : evaluate(node.from, pv.value, env)) {
    for (const to of node.to === null ? OPEN : evaluate(node.to, pv.value, env)) {
      for (const target of evaluatePaths(node.target, pv, env)) {
        if (target.path === null) throw invalidElement(sliceKey(from, to), target.value);
        let out;
        try {
          out = sliceValue(target.value, from, to);
        } catch (err) {
          if (node.optional && err instanceof JqError) continue;
          throw err;
        }
        yield { path: [...target.path, sliceKey(from, to)], value: out };
      }
    }
  }
});

definePaths('Iterate', function* iteratePaths(node, pv, env) {
  for (const target of evaluatePaths(node.target, pv, env)) {
    if (target.path === null) throw invalidIterate(target.value);
    let pairs;
    try {
      pairs = entriesOf(target.value);
    } catch (err) {
      if (node.optional && err instanceof JqError) continue;
      throw err;
    }
    for (const [key, value] of pairs) yield { path: [...target.path, key], value };
  }
});

// A call in path mode: a user def or a filter parameter runs its body in path mode on the same pair, its `$`
// parameters bound in value mode on the pair's value (callDefinition does that); a jq-source builtin likewise; a
// builtin with a `paths` generator uses it; any other builtin falls back to the identity rule, its outputs read in
// value mode.
definePaths('Call', function* callPaths(node, pv, env) {
  const definition = env.getFunc(node.name, node.args.length);
  if (definition !== undefined) {
    yield* callDefinition(definition, node.args, pv.value, env, (bound) => evaluatePaths(definition.body, pv, bound));
    return;
  }
  const builtin = builtinOf(node.name, node.args.length);
  if (builtin === undefined) throw new JqCompileError(`${node.name}/${node.args.length} is not defined`);
  if (builtin.paths !== undefined) {
    yield* builtin.paths(pv, node.args.map((arg) => ({ node: arg, env })), env);
    return;
  }
  if (builtin.fn !== undefined) {
    // An fn builtin computes a fresh value from its inputs: a number or a string it makes is never the input's,
    // however equal (`"string" | path(type)` raises), while null, true, false and a container keep the path only
    // where they are the input's value (min and max return an element, never the input array, so they raise too).
    // The one exception is ltrimstr, rtrimstr and trimstr (L50-affixes): jq defines them in jq source with `.` in
    // the branch that strips nothing, so that branch passes the input through and the identity rule applies to it.
    // Their stripping branches would need slice paths, which belong to L50's file, not this leaf's.
    const passthrough = node.name === 'ltrimstr' || node.name === 'rtrimstr' || node.name === 'trimstr';
    for (const value of evaluate(node, pv.value, env)) {
      const keep = passthrough ? identical(value, pv.value) : keepsPath(value, pv.value);
      yield { path: keep ? pv.path : null, value };
    }
    return;
  }
  if (builtin.gen !== undefined) {
    // A gen builtin yields values drawn from its inputs (select, the type selectors, first, debug): the identity
    // rule covers those, a number or a string that flows through keeping the path (`1 | path(select(.))` is `[]`).
    for (const value of evaluate(node, pv.value, env)) {
      yield { path: identical(value, pv.value) ? pv.path : null, value };
    }
    return;
  }
  const source = sourceDefinition(builtin);
  yield* callDefinition(source, node.args, pv.value, env, (bound) => evaluatePaths(source.body, pv, bound));
});

definePaths('FuncDef', function* funcDefPaths(node, pv, env) {
  const definition = { params: node.params, body: node.body, env: null };
  const nextEnv = env.withFunc(node.name, node.params.length, definition);
  definition.env = nextEnv;
  yield* evaluatePaths(node.rest, pv, nextEnv);
});

// The source runs in value mode, the body in path mode on the enclosing pair (see the header: a bound variable
// carries no path of its own).
definePaths('Bind', function* bindPaths(node, pv, env) {
  for (const value of evaluate(node.source, pv.value, env)) {
    yield* bindPatterns(node.patterns, value, env, (bound) => evaluatePaths(node.body, pv, bound));
  }
});

// A literal, a string template and a binary operator make a fresh value: a number or a string never keeps the path.
definePaths('Literal', function* literalPaths(node, pv) {
  yield { path: keepsPath(node.value, pv.value) ? pv.path : null, value: node.value };
});

definePaths('Template', (node, pv, env) => freshOutputs(node, pv, env));

definePaths('Binary', (node, pv, env) => freshOutputs(node, pv, env));

// --- getPath / pathsOf (DESIGN.md "Signatures": later leaves read paths through these) ------------------------------

/** jq's getpath of one path array on one value: each key read by indexValue, in order. */
export function getPath(value, path) {
  if (!Array.isArray(path)) throw new JqError('Path must be specified as an array');
  let current = value;
  for (const key of path) current = indexValue(current, key);
  return current;
}

/** The path arrays `path(node)` yields on `value` in `env`, with jq's "Invalid path expression with result ..."
// error for a result that is no path. */
export function pathsOf(node, value, env) {
  const out = [];
  for (const pv of evaluatePaths(node, { path: [], value }, env)) {
    if (pv.path === null) throw new JqError(`Invalid path expression with result ${dumpTrunc(pv.value)}`);
    out.push(pv.path);
  }
  return out;
}

// --- builtins -------------------------------------------------------------------------------------------------------

// path(f): each path of f's outputs, lazily, raising on the first output that is no path.
function* pathGen(input, args, env) {
  for (const pv of evaluatePaths(args[0].node, { path: [], value: input }, args[0].env)) {
    if (pv.path === null) throw new JqError(`Invalid path expression with result ${dumpTrunc(pv.value)}`);
    yield pv.path;
  }
}

// getpath(p) in path mode: the value getpath reads at p, on the path the call stands on followed by p; a call on a
// non-path yields a non-path, so path() raises on its value or a later step raises on the access.
function* getpathPaths(pv, args, env) {
  for (const arg of evaluate(args[0].node, pv.value, args[0].env)) {
    const value = getPath(pv.value, arg);
    yield { path: pv.path === null ? null : [...pv.path, ...arg], value };
  }
}

defineBuiltin({ name: 'path', arity: 1, gen: pathGen });
defineBuiltin({ name: 'getpath', arity: 1, fn: (input, path) => getPath(input, path), paths: getpathPaths });
defineBuiltin({ name: 'paths', arity: 0, gen: pathsGen });
defineBuiltin({ name: 'paths', arity: 1, gen: pathsFilterGen });

// Every path of `value` but the root, pre-order, containers included.
function* walkPaths(value, prefix) {
  if (Array.isArray(value)) {
    for (let i = 0; i < value.length; i++) {
      const path = [...prefix, i];
      yield path;
      yield* walkPaths(value[i], path);
    }
  } else if (isObject(value)) {
    for (const key of Object.keys(value)) {
      const path = [...prefix, key];
      yield path;
      yield* walkPaths(value[key], path);
    }
  }
}

function* pathsGen(input) {
  yield* walkPaths(input, []);
}

// paths(f): for each path of the input, f on the value there, run to completion first; one yield of the path for
// each truthy output, an error of f yielding nothing for the path and stopping the walk.
function* pathsFilterGen(input, args, env) {
  for (const path of walkPaths(input, [])) {
    const outputs = [...evaluate(args[0].node, getPath(input, path), args[0].env)];
    for (const out of outputs) if (truthy(out)) yield path;
  }
}
