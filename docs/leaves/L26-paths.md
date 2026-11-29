# L26-paths

Path expressions: `path(f)`, `getpath(p)`, `paths`, `paths(f)`, and path mode for
`.`, `|`, `,`, access, slices, iteration, calls, `as` and def. Three files:
`src/eval/paths.js`, `test/L26-paths.test.js`, this doc. Path mode of `if`,
`//`, `try`, `reduce`, `foreach` and `label` is L27's, not this leaf's; `setpath`,
`delpaths`, `del` and `pick` are L28's.

## The values

`path(f)` yields each path of `f`'s outputs, lazily, and raises
`Invalid path expression with result <value>` on the first output that is no
path of the input (`path(.a, 1)` yields `["a"]` and then raises). `getpath(p)`
reads the value at the path array `p` (`getpath(["a","b"])` on `{"a":{"b":2}}`
is `2`; a missing key reads `null`; a non-array argument raises
`Path must be specified as an array`). `paths` yields every path of the input
but the root, pre-order, containers included (`{"a":1,"b":[2,3]}` gives `["a"]`,
`["b"]`, `["b",0]`, `["b",1]`). `paths(f)` walks those paths in the same order
and yields a path once for each truthy output of `f` on the value there, `f`
run to completion for that path first, so an error of `f` yields nothing for
the path and stops the walk (`paths((1, error("e")))` on `{"x":1}` yields
nothing and raises `"e"`).

## Path mode

In path mode each output is a pair `{path, value}`; `path` is an array of keys
(numbers, strings, and `{start, end}` objects for slices) or `null` for a value
that is no path of the input.

- `.` passes its pair through; `f | g` and `f, g` compose in path mode.
- `.a`, `.[k]`, `.[a:b]` and `.[]` extend the path with the key, the slice
  object its bounds evaluate to (null for an open end), or each entry's key.
  A non-path reaching one raises `Invalid path expression near attempt to
  access element <key> of <value>` or `... near attempt to iterate through
  <value>`; an optional step still raises it, because it is not the step's
  own error (only its own `Cannot index ...` / `Cannot iterate ...` is
  swallowed: `1 | path(.a?)` gives nothing, `null | path(1 | .a?)` raises).
- A call runs its body in path mode on the same pair: a user def, a filter
  parameter, and a jq-source builtin alike. A builtin with a `paths`
  generator uses it; any other builtin falls back to the identity rule, with
  one split (below).
- `E as P | Q` runs `E` in value mode and `Q` in path mode on the enclosing
  pair: a bound variable carries no path of its own, so `$x` keeps the pair's
  path only where the identity rule keeps it (`path(.a | . as $x | $x)` is
  `["a"]`, `path(.a as $x | $x)` raises). A `def` body runs in path mode on
  the same pair.
- `getpath(p)` in path mode yields the path of its argument prefixed by the
  path the call itself stands on (`path(.a | getpath(["b"]))` on
  `{"a":{"b":2}}` is `["a","b"]`); a call on a non-path yields a non-path, so
  `path(1 | getpath([]))` raises on its value and `path(1 | getpath([]) | .a)`
  raises on the access.

## Fresh values never keep the path

A node that makes a fresh value never keeps the input's path for a number or
a string, however equal it is: `1 | path(1)`, `1 | path(1 + 0)` and
`"a" | path("\(.)")` all raise. Null, true and false keep it when they are the
input's value (`true | path(. == true)` is `[]`, `true | path(1 < 2)` is `[]`).
That is why Literal, Template and Binary have their own path evaluators here
(they share the `keepsPath` rule), while Var, `select` and the other
flow-through forms keep core/eval.js's identity rule. The same split runs a
builtin call without a `paths` generator: an `fn` builtin computes a fresh
value (`"string" | path(type)` raises, `[1,5] | path(min)` raises), a `gen`
builtin yields values drawn from its inputs (`1 | path(select(.))` is `[]`).
The one exception is `ltrimstr`, `rtrimstr` and `trimstr` (L50-affixes): jq
defines them in jq source with `.` in the branch that strips nothing, so that
branch passes the input through and the identity rule applies to it. Their
stripping branches would need slice paths (`"ab" | path(ltrimstr("a"))` is
`[{"start":1,"end":null}]` in jq 1.8.2), which belong to L50's file, not this
leaf's — this leaf does not implement them.

## The form

`getPath(value, path)` and `pathsOf(node, value, env)` are exported for later
leaves (DESIGN.md "Signatures"): `getPath` folds `indexValue` over the path
array, `pathsOf` collects what `path(node)` yields and raises on a result that
is no path. `path(f)` itself does not use `pathsOf` — it yields each path as
it is produced, so outputs before an error still reach the caller.
