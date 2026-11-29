# L31-update-ops

Arithmetic update-assignment `+=`, `-=`, `*=`, `/=`, `%=` and `//=`. All of it is in
`src/eval/update-ops.js`, checked against the `jq-1.8.2` binary and against jq's own source
(`src/parser.y`'s `gen_update` / `gen_definedor_assign`, `src/builtin.jq`'s `_modify`).

## Shape

- `a <op>= b` is `{kind: 'UpdateOp', op, left, right}`. All six bind at power 40, associativity `none`,
  like `=` and `|=` (DESIGN.md "The parser").

## Semantics

jq compiles `a += b` as: duplicate the input, evaluate `b` ONCE on the original input, store it in a fresh
variable, then `_modify(a; . + $b)` — and `a //= b` the same with `. // $b`. The implementation does
exactly that, by delegating to L29's landed `Update` evaluator with the update function built as a `Binary`
(`. <op> <literal rhs>`) or an `Alternative` (`. // <literal rhs>`).

That gives, all probed on real jq 1.8.2:

- The RHS sees the ORIGINAL input, never the value at the path: `.foo += .foo` on `{"foo":2}` is
  `{"foo":4}`; `.[] //= .[0]` gives `"hello"` for a false element; `(.a,.b) += .a` on `{"a":1,"b":2}` is
  `{"a":2,"b":3}` (the RHS is evaluated once, not once per path).
- The RHS is evaluated even when the left side is truthy: `.a //= error("x")` on `{"a":1}` raises `"x"`.
- Each output of the RHS forks a whole `_modify` run: `.a += (2,3)` yields `{"a":3}` then `{"a":4}`;
  `.a //= (2,3)` on `{"a":null}` yields `{"a":2}` then `{"a":3}`.
- An empty RHS yields nothing at all: `.a += empty` has no output — it does NOT delete the path.
- `//=` keeps a truthy left side (`0`, `""`, `[]` stay), and takes the RHS for `false` and `null`
  (and for a missing path, whose value is `null`).
- Inside `_modify` only the first output of the update is kept, an error aborts with no output, and a
  path the update leaves empty is deleted at the end; the update `. <op> $b` always yields exactly one
  value or throws, so no delete ever happens here — but the reuse keeps every edge identical to L29.
- The operators themselves are jq's `+` `-` `*` `/` `%` (object merge and deep merge for `*`, string
  repetition, string division, integer modulo): `.a += {"y":2}` merges, `.a *= 2` on `"ab"` is `"abab"`,
  `.a /= "x"` on `"aXbXc"` is `["a","b","c"]`.
- A missing path reads as `null`, and `setpath` builds the intermediates: `.b += 1` on `{"a":1}` is
  `{"a":1,"b":1}`; `.a.b += 1` on `{}` is `{"a":{"b":1}}`.

## Errors

- A bad operand pair raises jq's type error: `.a += 1` on `{"a":"x"}` is
  `string ("x") and number (1) cannot be added`; `.a /= 0` is
  `number (7) and number (0) cannot be divided because the divisor is zero`.
- A failing RHS raises before any path is touched, and a first path that fails aborts the whole update
  with no output.
- A left side that is no path raises `Invalid path expression with result ...` (`.a + 1 += 2`).
