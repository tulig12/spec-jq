# L77-streams

`tostream`, `fromstream(f)` and `truncate_stream(f)`. All of it is in `src/builtins/streams.js`,
after jq-1.8.2's `src/builtin.jq` (`def truncate_stream`, `def fromstream`, `def tostream`), checked
against the `jq-1.8.2` binary. Built on the landed leaves: `setPath` (L28), `compare` (L11),
`entriesOf` (L26's paths), `indexValue`/`sliceValue` (L06), `add` (L09) and `length` (L04).

## tostream

A post-order walk. A leaf, or an empty container, is the pair `[path, value]`; a non-empty container is
its children first, then one close marker `[lastChildPath]` — a one-element array holding the path of
the container's last child. So `[1,2]` is `[[0],1]`, `[[1],2]`, `[[1]]`; `{"a":1}` is `[["a"],1]`,
`[["a"]]`; `[]` is `[[[], []]]`; a scalar `5` is `[[[], 5]]`.

## fromstream

jq's definition, literally, with the state `{x, e}` kept as an object and `setPath` doing the setting:

```
def fromstream(i): {x: null, e: false} as $init |
  foreach i as $i ($init
; if .e then $init else . end
  | if $i|length == 2
    then setpath(["e"]; $i[0]|length==0) | setpath(["x"]+$i[0]; $i[1])
    else setpath(["e"]; $i[0]|length==1) end
; if .e then .x else empty end);
```

- For each pair the filter yields: if the state already emitted, it resets first; a pair of length two
  sets `e` from whether its path is empty and writes its value at that path; any other pair sets `e`
  from whether its first element is a one-element path; then, if `e`, the accumulated value is emitted.
- A close marker emits the whole accumulated value, whatever its path is — only the path's length
  matters, and only a length of one emits. A stream with no close marker therefore emits nothing at
  all, and after an emit the state starts over from `null`, so the next value is built fresh.
- `setpath` walks down through `null`, so a path like `[0,"a"]` builds `[{"a":1}]` and never raises;
  the error only comes when a real container is in the way (`[[-1],1]` on `null` is the out-of-bounds
  error, and `[[0,"a"],1]` on `[9]` is `Cannot index array with string ("a")`).
- A pair that is not an array, or whose first element cannot be indexed, raises exactly as jq's does
  (`fromstream(5)` is `Cannot index number with number (0)`).

## truncate_stream

```
def truncate_stream(stream):
. as $n | null | stream |. as $input | if (.[0]|length) > $n then setpath([0];$input[0][$n:]) else empty end;
```

- The input is the number of leading path elements to strip, and the filter runs on `null` (the
  `null | stream` in the definition) — which is why `truncate_stream(paths)` and
  `truncate_stream(["a"])` on an object input emit nothing.
- For each pair the filter yields, if the length of its path is greater than the input in jq's total
  order (`compare`, L11), the pair is emitted with its path sliced from the input on; anything else is
  dropped. A `null` input keeps the whole path (a slice from `null` is the whole array); a boolean
  input is the slice error (`Array/string slice indices must be integers`); a float input is floored.

## Left to other leaves

- `paths` and `getpath` are L26's; `setpath` is L28's; the `length` and comparison used here are L04's
  and L11's. This leaf only wires them together after `builtin.jq`.
- Object keys are visited in the tree's JavaScript order, so an object with integer-like keys comes out
  in numeric order rather than jq's insertion order (the same accepted divergence as everywhere else
  in the tree).
